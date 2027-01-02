import { stripVTControlCharacters as plain } from 'node:util';

import { route, RouteError, type MultiCli, type CachedCli, type Catalog } from './routes.js';
import type { Cli, Context, Runtime, Definition, Command, LazyCommand } from '../command.js';
import type { BuiltCli } from '../config/types.js';
import type { Options } from '../input/options.js';
import { renderHelp } from '../help/help.js';
import { errorJson, parse, switchValue, UsageError } from '../input/parse.js';
import { SettingsConflict } from '../input/definition.js';
import { palette } from '../help/terminal.js';
import { renderUsage } from '../help/usage.js';
import { displayVersion } from './version.js';

import { diagnostic, failureCode, Failure, formatDiagnostic } from './diagnostic.js';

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
    new Promise<void>((resolve, reject) => {
      // Node also emits 'error' after invoking the write callback on a broken pipe.
      const failed = (error: Error) => reject(error);
      const detach = () => stream.off('error', failed);
      stream.once('error', failed);
      try {
        stream.write(text, (error) => {
          if (error) {
            setImmediate(detach);
            reject(error);
          } else {
            detach();
            resolve();
          }
        });
      } catch (error) {
        detach();
        reject(error);
      }
    });
}

/** dispatch one invocation and return its exit status after pending writes finish. */
export function run<const O extends Options, R>(cli: Cli<O, R>, runtime?: Runtime): Promise<number>;
export function run<const O extends Options, R>(
  cli: Omit<Cli<O, R>, 'command'> & { command: LazyCommand<O, R> },
  runtime?: Runtime,
): Promise<number>;
export function run(
  cli: MultiCli | CachedCli | BuiltCli<unknown>,
  runtime?: Runtime,
): Promise<number>;
export async function run(
  root: Definition | MultiCli | CachedCli | BuiltCli<unknown>,
  runtime: Runtime = {},
): Promise<number> {
  let prepared: Awaited<ReturnType<BuiltCli<unknown>['prepare']>> | undefined;
  let selected: Definition | undefined;
  let fallback: Catalog | Definition | undefined;
  const args = runtime.argv ?? process.argv.slice(2);
  const env = runtime.env ?? process.env;
  const stdout = runtime.stdout ?? writer(process.stdout);
  const stderr = runtime.stderr ?? writer(process.stderr);
  const color = (tty: boolean) => !env.NO_COLOR && (env.FORCE_COLOR === '1' || tty);
  const display = {
    theme: 'prepare' in root ? undefined : root.theme,
    color: color(!runtime.stdout && !!process.stdout.isTTY),
    width: process.stdout.columns || 80,
  };
  const errColor = color(!runtime.stderr && !!process.stderr.isTTY);
  let status = 0;
  let json: boolean | undefined;
  let outputStarted = false;
  let stream: 'text' | 'jsonl' | undefined;
  let pending = Promise.resolve();
  let writeFailed = false;
  function line(text: string) {
    pending = pending
      .then(() => stderr((errColor ? text : plain(text)) + '\n'))
      .catch(() => {
        writeFailed = true;
      });
  }
  function write(kind: 'text' | 'jsonl', text: string) {
    if (json) throw new Error('return one result when using --json');
    if (stream && stream !== kind) throw new Error('cannot mix text and JSON lines');
    stream = kind;
    const task = pending.then(() => stdout(text));
    pending = task.catch(() => {
      writeFailed = true;
    });
    return task;
  }
  function inspect(built: BuiltCli<unknown>) {
    const info = built.builtins?.(runtime);
    if (!info) return;
    fallback = info.cli;
    try {
      const { cli, argv } = route(info.cli, info.argv);
      fallback = cli;
      const input = parse(cli, argv, env);
      if (input.action !== 'run') return { cli, input };
    } catch {
      // A provider may own the route. Preserve the original preparation error.
    }
  }
  async function resolveInvocation() {
    if ('prepare' in root) {
      const end = args.indexOf('--');
      if (args.some((arg, i) => (end < 0 || i < end) && (arg === '-V' || arg === '--version'))) {
        const preview = inspect(root);
        if (preview?.input.action === 'version') return preview;
      }
      try {
        prepared = await root.prepare(runtime);
      } catch (error) {
        const preview = inspect(root);
        if (!preview || error instanceof SettingsConflict) throw error;
        const label = palette({ theme: preview.cli.theme, color: errColor }).warning('warning');
        line(
          label +
            ': showing built-in help only: ' +
            (error instanceof Error ? error.message : String(error)),
        );
        return preview;
      }
      root = { ...prepared.cli, load: prepared.load };
      display.theme = root.theme;
    }
    const { cli, argv } = route(
      root,
      prepared && !prepared.cli.configuration ? prepared.argv : args,
    );
    selected = cli;
    return { cli, input: parse(cli, argv, env) };
  }
  try {
    const { cli, input } = await resolveInvocation();
    display.theme = cli.theme;
    const diagnostics = palette({ theme: cli.theme, color: errColor });
    json = input.json;
    outputStarted = input.action !== 'run';
    if (input.action === 'version') {
      const version = displayVersion(cli.version, runtime.entrypoint);
      await stdout((input.json ? JSON.stringify({ version }) : version) + '\n');
    } else if (input.action !== 'run') {
      const help = renderHelp(cli, input.action, {
        ...display,
        color: display.color && !input.json,
      });
      const text = input.json ? JSON.stringify({ help }) : help;
      await stdout(text.endsWith('\n') ? text : text + '\n');
    } else {
      const { debug } = input;
      const trace = debug && enabled(debug.namespace, debug.selector);
      const interactive = runtime.interactive ?? (process.stdin.isTTY && process.stderr.isTTY);
      const context: Context<Options> = {
        path: cli.path ?? [],
        globals: input.globals,
        forwarded: input.forwarded,
        json,
        setExitCode(code) {
          status = code === 0 ? 0 : failureCode(code);
        },
        write(text) {
          return write('text', text);
        },
        writeJsonLine(value) {
          const text = JSON.stringify(value);
          if (text === undefined) throw new Error('expected a JSON record');
          return write('jsonl', text + '\n');
        },
        options: input.options,
        supplied: input.supplied,
        explicit: input.explicit,
        auto: input.auto || !interactive,
        style: palette({ ...display, color: display.color && !input.json }),
        debug(message) {
          if (trace) line(diagnostics.dim('debug ' + debug.namespace) + ': ' + message);
        },
        warn(problem) {
          line(formatDiagnostic(diagnostics.warning('warning'), diagnostic(problem)));
        },
        error(problem) {
          line(formatDiagnostic(diagnostics.error('error'), diagnostic(problem)));
        },
        fail(problem, code = 1) {
          throw new Failure(diagnostic(problem), failureCode(code));
        },
      };
      if (prepared) Object.assign(context, { config: prepared.config });
      // The selected definition and its parsed values always travel together.
      type Handler = Pick<Command<Options, unknown>, 'run' | 'format'>;
      const leaf = cli.command as Handler | LazyCommand<Options, unknown>;
      const handler =
        'schema' in root
          ? await root.load(context.path)
          : 'load' in leaf
            ? await leaf.load()
            : leaf;
      const command = typeof handler === 'function' ? { run: handler } : handler;
      if (typeof command?.run !== 'function')
        throw new Error('expected a run handler for ' + cli.name);
      const result = await command.run(context);
      if (result !== undefined) {
        if (stream) throw new Error('return no result after streaming output');
        const text = input.json
          ? JSON.stringify(result)
          : command.format
            ? command.format(result, context)
            : result;
        if (typeof text !== 'string') throw new Error('return a string or supply a formatter');
        await pending;
        outputStarted = true;
        await stdout(text.endsWith('\n') ? text : text + '\n');
      } else if (input.json) throw new Error('expected a JSON result');
    }
  } catch (error) {
    const cli = error instanceof RouteError ? error.scope : selected;
    const scope = cli ?? ('prepare' in root ? fallback : root);
    if (json === undefined && scope) json = errorJson(scope, args, env);
    let problem =
      error instanceof Failure
        ? error.problem
        : diagnostic(error instanceof Error ? error.message : String(error));
    status = error instanceof Failure ? error.code : status || 1;
    if (runtime.onError && !(error instanceof Failure)) {
      try {
        const report = await runtime.onError(error);
        problem = diagnostic(report);
        status = failureCode(report.code);
      } catch {
        /* Keep the original failure if the custom reporter fails. */
      }
    }
    if (json && !outputStarted) {
      const { message, ...details } = problem;
      await pending;
      try {
        await stdout(
          JSON.stringify({
            ok: false,
            status: 'error',
            error: message,
            exitCode: status,
            ...details,
          }) + '\n',
        );
      } catch {
        /* Keep the failure status and report it on stderr even if stdout closed. */
      }
    }
    let label = 'error';
    try {
      label = palette({ theme: display.theme, color: errColor }).error(label);
    } catch {
      /* Invalid palette. */
    }
    line(formatDiagnostic(label, problem));
    if (cli && error instanceof UsageError) {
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
  if (prepared) {
    try {
      await prepared.finish();
    } catch (error) {
      line(
        'warning: command cache refresh failed: ' +
          (error instanceof Error ? error.message : String(error)),
      );
      await pending;
    }
  }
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
