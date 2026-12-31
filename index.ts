import Debug from 'debug';

import type { Command, Options, Values } from './command.js';
import { renderHelp } from './help.js';
import { parse, switchValue } from './parse.js';

export type { Command, Options, Values } from './command.js';
export { renderHelp } from './help.js';

export async function run<O extends Options, R>(
  command: Command<O>,
  handler: (options: Values<O>, debug: (message: string) => void) => R | Promise<R>,
  format: (result: R) => string,
  argv = process.argv.slice(2),
): Promise<void> {
  const input = parse(command, argv, process.env);
  if (input.action === 'version') {
    const version = typeof command.version === 'function' ? command.version() : command.version;
    process.stdout.write('v' + (version || '0.0.0-unreleased').replace(/^v/, '') + '\n');
    return;
  }
  if (input.action !== 'run') {
    const color =
      !process.env.NO_COLOR && (process.stdout.isTTY || process.env.FORCE_COLOR === '1');
    process.stdout.write(renderHelp(command, input.action, color) + '\n');
    return;
  }

  const log = command.debug && Debug(command.debug.namespace);
  // Override only this logger. Debug.enable would also change the host's DEBUG.
  if (log && input.debug !== undefined) {
    log.enabled = switchValue(input.debug) ?? input.debug.split(',').includes(log.namespace);
  } else if (log && process.env.DEBUG === undefined) {
    log.enabled = process.env.RUNNER_DEBUG === '1';
  }
  const result = await handler(input.options, (message) => log?.('%s', message));
  const output = input.json ? JSON.stringify(result) : format(result);
  if (output === undefined) throw new Error('expected a JSON result');
  process.stdout.write(output + '\n');
}
