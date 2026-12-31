import { stripVTControlCharacters as plain } from 'node:util';

import type { Cli, Context, Runtime } from '../command.js';
import type { Options } from '../input/options.js';
import { renderHelp } from '../help/help.js';
import { parse, switchValue, UsageError } from '../input/parse.js';
import { palette } from '../help/terminal.js';
import { renderUsage } from '../help/usage.js';
import { displayVersion } from './version.js';

class Failure extends Error {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message);
  }
}

function enabled(namespace: string, value: string) {
  const flag = switchValue(value);
  if (flag !== undefined) return flag;
  let matched = false;
  for (const token of value.split(/[,\s]+/)) {
    const exclude = token.startsWith('-');
    const pattern = exclude ? token.slice(1) : token;
    if (
      pattern === namespace ||
      (pattern.endsWith('*') && namespace.startsWith(pattern.slice(0, -1)))
    ) {
      if (exclude) return false;
      matched = true;
    }
  }
  return matched;
}

function writer(stream: NodeJS.WriteStream) {
  return (text: string) =>
    new Promise<void>((resolve, reject) =>
      stream.write(text, (error) => (error ? reject(error) : resolve())),
    );
}

export async function run<O extends Options, R>(
  cli: Cli<O, R>,
  runtime: Runtime = {},
): Promise<number> {
  const { command } = cli;
  const env = runtime.env ?? process.env;
  const stdout = runtime.stdout ?? writer(process.stdout);
  const stderr = runtime.stderr ?? writer(process.stderr);
  const color = (tty: boolean) => !env.NO_COLOR && (env.FORCE_COLOR === '1' || tty);
  const display = {
    theme: cli.theme,
    color: color(!runtime.stdout && !!process.stdout.isTTY),
    width: process.stdout.columns || 80,
  };
  const errColor = color(!runtime.stderr && !!process.stderr.isTTY);
  let status = 0;
  let pending = Promise.resolve();
  let writeFailed = false;
  function line(text: string) {
    pending = pending
      .then(() => stderr((errColor ? text : plain(text)) + '\n'))
      .catch(() => {
        writeFailed = true;
      });
  }
  try {
    const diagnostics = palette({ theme: cli.theme, color: errColor });
    const input = parse(cli, runtime.argv ?? process.argv.slice(2), env);
    if (input.action === 'version') {
      await stdout(displayVersion(cli.version, runtime.entrypoint) + '\n');
    } else if (input.action !== 'run') {
      const text = renderHelp(cli, input.action, display);
      await stdout(text.endsWith('\n') ? text : text + '\n');
    } else {
      const { debug } = input;
      const trace = debug && enabled(debug.namespace, debug.selector);
      const interactive = runtime.interactive ?? (process.stdin.isTTY && process.stderr.isTTY);
      const context: Context<O> = {
        options: input.options,
        supplied: input.supplied,
        auto: input.auto || !interactive,
        style: palette({ ...display, color: display.color && !input.json }),
        debug(message) {
          if (trace) line(diagnostics.dim('debug ' + debug.namespace) + ': ' + message);
        },
        warn(message) {
          line(diagnostics.warning('warning') + ': ' + message);
        },
        error(message) {
          line(diagnostics.error('error') + ': ' + message);
        },
        fail(message, code = 1) {
          throw new Failure(message, Number.isInteger(code) && code > 0 && code <= 255 ? code : 1);
        },
      };
      const result = await command.run(context);
      if (result !== undefined) {
        const text = input.json
          ? JSON.stringify(result)
          : command.format
            ? command.format(result)
            : result;
        if (typeof text !== 'string') throw new Error('return a string or supply a formatter');
        await pending;
        await stdout(text.endsWith('\n') ? text : text + '\n');
      } else if (input.json) throw new Error('expected a JSON result');
    }
  } catch (error) {
    let message = error instanceof Error ? error.message : String(error);
    status = error instanceof Failure ? error.code : 1;
    if (runtime.onError && !(error instanceof Failure)) {
      try {
        const report = await runtime.onError(error);
        message = report.message;
        if (Number.isInteger(report.code) && report.code > 0 && report.code <= 255)
          status = report.code;
      } catch {
        /* Keep the original failure if the custom reporter fails. */
      }
    }
    let label = 'error';
    try {
      label = palette({ theme: cli.theme, color: errColor }).error(label);
    } catch {
      /* Invalid palette. */
    }
    line(label + ': ' + message);
    if (error instanceof UsageError) {
      try {
        line(
          '\n' +
            renderUsage(cli, 'quick', { ...display, color: errColor }) +
            '\n\ntry ' +
            cli.name +
            ' -h',
        );
      } catch {
        /* A broken usage override must not hide the original failure. */
      }
    }
  }
  await pending;
  try {
    await runtime.drain?.();
  } catch (error) {
    if (!status) {
      status = 1;
      line('error: ' + (error instanceof Error ? error.message : String(error)));
      await pending;
    }
  }
  return status || (writeFailed ? 1 : 0);
}
