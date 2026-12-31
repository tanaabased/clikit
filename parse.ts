import { parseArgs, type ParseArgsConfig } from 'node:util';

import type { Command, Options, Values } from './command.js';

export function switchValue(value: string): boolean | undefined {
  const key = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'enabled'].includes(key)) return true;
  if (['', '0', 'false', 'no', 'off', 'disabled'].includes(key)) return false;
}

function flag(value: string, name: string): boolean {
  const enabled = switchValue(value);
  if (enabled === undefined) throw new Error(`expected on or off for --${name}`);
  return enabled;
}

function resolve(name: string, option: Options[string], raw: string | string[] | undefined) {
  if (option.type === 'list') {
    if (Array.isArray(raw)) return raw;
    return (
      raw
        ?.split(',')
        .map((item) => item.trim())
        .filter(Boolean) ?? [...option.default]
    );
  }
  if (Array.isArray(raw)) throw new Error(`expected one value for --${name}`);
  if (option.type === 'boolean') return raw === undefined ? option.default : flag(raw, name);
  if (option.type === 'number') {
    const value = raw === undefined ? option.default : Number(raw);
    if (
      raw?.trim() === '' ||
      !Number.isFinite(value) ||
      (option.min !== undefined && value < option.min) ||
      (option.max !== undefined && value > option.max)
    ) {
      throw new Error(`invalid number for --${name}`);
    }
    return value;
  }
  const value = raw ?? option.default;
  if (option.choices && !option.choices.includes(value)) {
    throw new Error(`expected --${name} to be one of ${option.choices.join(', ')}`);
  }
  return value;
}

type Invocation<O extends Options> =
  | { action: 'quick' | 'full' | 'version' }
  | { action: 'run'; options: Values<O>; json: boolean; debug?: string };

export function parse<O extends Options>(
  command: Command<O>,
  argv: string[],
  env: Record<string, string | undefined>,
): Invocation<O> {
  const schema: NonNullable<ParseArgsConfig['options']> = {
    help: { type: 'boolean' },
    version: { type: 'boolean', short: 'V' },
  };
  const switches = new Set<string>();
  for (const [name, option] of Object.entries(command.options)) {
    if (!/^[a-z][a-z0-9-]*$/.test(name) || ['help', 'version', 'debug', 'json'].includes(name)) {
      throw new Error(`invalid option name: ${name}`);
    }
    schema[name] = { type: 'string', multiple: option.type === 'list' };
    if (option.type === 'boolean') switches.add('--' + name);
  }
  for (const name of ['debug', 'json'] as const) {
    if (!command[name]) continue;
    schema[name] = { type: 'string' };
    switches.add('--' + name);
  }
  // Keep quick help distinct from --help. Never rewrite a trailing argument.
  const end = argv.indexOf('--');
  const args = argv.map((arg, i) =>
    end >= 0 && i >= end ? arg : switches.has(arg) ? arg + '=1' : arg,
  );
  if (args.slice(0, end < 0 ? args.length : end).includes('-h')) return { action: 'quick' };
  const { values } = parseArgs({ args, options: schema });
  if (values.help) return { action: 'full' };
  if (values.version) return { action: 'version' };
  const options = Object.fromEntries(
    Object.entries(command.options).map(([name, option]) => {
      const raw = values[name] ?? (option.env ? env[option.env] : undefined);
      return [name, resolve(name, option, raw as string | string[] | undefined)];
    }),
  ) as Values<O>;
  const debug = command.debug;
  return {
    action: 'run',
    options,
    json: flag(String(values.json ?? '0'), 'json'),
    debug: (values.debug as string | undefined) ?? (debug?.env ? env[debug.env] : undefined),
  };
}
