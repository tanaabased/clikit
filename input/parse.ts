import type { Cli, Definition } from '../command.js';
import type { Options, Values } from './options.js';
import { describe, key, minimum, settingWidth, type Field } from './definition.js';

export function switchValue(value: string): boolean | undefined {
  const key = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'enabled'].includes(key)) return true;
  if (['', '0', 'false', 'no', 'off', 'disabled'].includes(key)) return false;
}

export class UsageError extends Error {}

// A route or validation error can precede the first output switch.
export function errorJson(
  cli: Definition | { name: string; envPrefix?: string; json?: boolean },
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
) {
  if (!('command' in cli ? cli.command.json : cli.json)) return false;
  let value = env[(cli.envPrefix ?? key(cli.name)) + '_JSON'];
  for (const arg of argv) {
    if (arg === '--') break;
    if (arg === '--json') value = '1';
    else if (arg === '--no-json') value = '0';
    else if (arg.startsWith('--json=')) value = arg.slice('--json='.length);
  }
  return switchValue(value ?? '') ?? false;
}

function flag(value: string, name: string) {
  const enabled = switchValue(value);
  if (enabled === undefined) throw new UsageError('expected on or off for ' + name);
  return enabled;
}

function resolve(field: Field, raw: string | string[] | undefined) {
  const { option, name, position, metavar } = field;
  const label = position === 'only' ? metavar : '--' + name;
  if (option.type === 'list') {
    const items = Array.isArray(raw)
      ? raw
      : (raw
          ?.split(',')
          .map((item) => item.trim())
          .filter(Boolean) ?? [...option.default]);
    const min = minimum(option);
    if (items.length < min) {
      const noun = (position ? metavar + ' argument' : 'value') + (min === 1 ? '' : 's');
      throw new UsageError(
        'expected at least ' + min + ' ' + noun + (position ? '' : ' for ' + label),
      );
    }
    return items;
  }
  if (Array.isArray(raw)) {
    if (raw.length !== 1) throw new UsageError('expected one value for ' + label);
    raw = raw[0];
  }
  if (option.type === 'boolean') return raw === undefined ? option.default : flag(raw, label);
  if (option.type === 'number') {
    const value = raw === undefined ? option.default : Number(raw);
    if (
      raw?.trim() === '' ||
      !Number.isFinite(value) ||
      (option.min !== undefined && value < option.min) ||
      (option.max !== undefined && value > option.max)
    )
      throw new UsageError('invalid number for ' + label);
    return value;
  }
  const value = raw ?? option.default;
  if (option.required && !value) throw new UsageError(label + ' is required');
  if (value !== undefined && option.choices && !option.choices.includes(value))
    throw new UsageError('expected ' + label + ' to be one of ' + option.choices.join(', '));
  return value;
}

type Invocation<O extends Options> =
  | { action: 'quick' | 'full' | 'version'; json: boolean }
  | {
      action: 'run';
      forwarded: readonly string[];
      options: Values<O>;
      globals: Values<Options>;
      json: boolean;
      auto: boolean;
      debug?: { namespace: string; selector: string };
      supplied: Set<keyof O>;
      explicit: Set<keyof O>;
    };

export function parse<O extends Options, R>(
  cli: Cli<O, R> | (Definition & { command: { options: O } }),
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): Invocation<O> {
  const { command } = cli;
  const { options, debug, positional, autoEnv, jsonEnv } = describe(cli);
  const named = new Map<string, Field>();
  for (const field of options) {
    if (field.position === 'only') continue;
    named.set('--' + field.name, field);
    if (field.option.short) named.set('-' + field.option.short, field);
  }
  const globals = new Set<string>();
  if (debug) globals.add('--debug');
  if (command.json) globals.add('--json');
  if (command.auto) globals.add('--auto');
  const values = new Map<string, string | string[]>();
  const paths: string[] = [];
  let forwarded: string[] = [];
  const jsonValue = () => String(values.get('json') ?? (jsonEnv ? env[jsonEnv] : undefined) ?? '0');
  // Help and version must remain available even with a malformed environment.
  const wantsJson = () => switchValue(jsonValue()) ?? false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--') {
      if (command.forward) forwarded = argv.slice(i + 1);
      else paths.push(...argv.slice(i + 1));
      break;
    }
    const width = settingWidth('configuration' in cli ? cli.configuration : undefined, arg);
    if (width) {
      i += width - 1;
      continue;
    }
    if (arg === '-h') return { action: 'quick', json: wantsJson() };
    if (arg === '--help') return { action: 'full', json: wantsJson() };
    if (arg === '--version' || arg === '-V') return { action: 'version', json: wantsJson() };
    if (!arg.startsWith('-') || arg === '-') {
      paths.push(arg);
      continue;
    }
    const split = arg.indexOf('=');
    const key = split < 0 ? arg : arg.slice(0, split);
    let value = split < 0 ? undefined : arg.slice(split + 1);
    if (key === '--no-json' && command.json && value === undefined) {
      values.set('json', '0');
      continue;
    }
    if (globals.has(key)) {
      values.set(key.slice(2), value ?? '1');
      continue;
    }
    if (key.startsWith('--no-') && !named.has(key) && value === undefined) {
      const positive = named.get('--' + key.slice(5));
      if (positive?.option.type === 'boolean') {
        values.set(positive.name, '0');
        continue;
      }
    }
    const field = named.get(key);
    if (!field) throw new UsageError('unknown option ' + key);
    const { option, name } = field;
    if (option.type === 'boolean') value ??= '1';
    if (value === undefined) {
      const next = argv[++i];
      if (
        next === undefined ||
        (next.startsWith('-') &&
          next !== '-' &&
          !(option.type === 'number' && Number.isFinite(Number(next))))
      )
        throw new UsageError(key + ' requires a value');
      value = next;
    }
    if (option.type === 'list') {
      const list = values.get(name) ?? [];
      if (Array.isArray(list)) list.push(value);
      values.set(name, list);
    } else values.set(name, value);
  }
  if (paths.length) {
    if (!positional) throw new UsageError('unexpected argument ' + paths[0]);
    if (values.has(positional))
      throw new UsageError('use either positional arguments or --' + positional);
    values.set(positional, paths);
  }
  if (command.forward === 'required' && !forwarded.length)
    throw new UsageError('expected arguments after --');
  const supplied = new Set<string>();
  const resolved = options.map((field) => {
    const raw = values.get(field.name) ?? (field.env ? env[field.env] : undefined);
    if (raw !== undefined && !field.global) supplied.add(field.name);
    return { global: field.global, entry: [field.name, resolve(field, raw)] as const };
  });
  const result = Object.fromEntries(
    resolved.filter((r) => !r.global).map((r) => r.entry),
  ) as Values<O>;
  const globalValues = Object.fromEntries(resolved.filter((r) => r.global).map((r) => r.entry));
  if (command.forms) {
    const matches = command.forms.filter(
      (f) =>
        f.required.every((n) => supplied.has(n)) &&
        [...supplied].every((n) => f.required.includes(n) || f.optional.includes(n)),
    );
    if (matches.length !== 1) throw new UsageError('expected exactly one supported invocation');
  }
  const json = flag(jsonValue(), '--json');
  const auto = autoEnv
    ? flag(String(values.get('auto') ?? env[autoEnv] ?? '0'), '--auto') ||
      json ||
      flag(env.CI ?? '', 'CI') ||
      flag(env.NONINTERACTIVE ?? '', 'NONINTERACTIVE')
    : json;
  return {
    action: 'run',
    forwarded,
    options: result,
    globals: globalValues,
    supplied,
    explicit: new Set(options.filter((o) => !o.global && values.has(o.name)).map((o) => o.name)),
    json,
    auto,
    debug: debug
      ? {
          namespace: debug.namespace,
          selector: String(
            values.get('debug') ??
              env[debug.env] ??
              env.DEBUG ??
              (env.RUNNER_DEBUG === '1' ? '1' : '0'),
          ),
        }
      : undefined,
  };
}
