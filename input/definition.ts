import type { Definition } from '../command.js';
import type { Option } from './options.js';
import { namespace } from '../runtime/namespace.js';

export class SettingsConflict extends Error {}

export function key(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

// Keep settings in the argument stream until the parser reaches them. Removing
// them earlier can join a value-taking flag to an unrelated positional argument.
export function settingWidth(configuration: Definition['configuration'], token: string) {
  if (!configuration || !token.startsWith('--')) return 0;
  const flag = token.split('=', 1)[0]!;
  if (token === '--no-cache' && Object.hasOwn(configuration, token)) return 1;
  if (
    Object.hasOwn(configuration, flag + ' <value>') ||
    Object.hasOwn(configuration, flag + ' <file>')
  )
    return token === flag ? 2 : 1;
  return 0;
}

export function describe(cli: Definition) {
  const { command } = cli;
  if (!command || 'commands' in cli) throw new Error('expected a single root command');
  if (!cli.name.trim()) throw new Error('expected a CLI name');
  const prefix = cli.envPrefix ?? key(cli.name);
  const debug =
    cli.debug === false
      ? undefined
      : {
          namespace: cli.debug?.namespace ?? namespace(cli.name),
          env: cli.debug?.env ?? prefix + '_DEBUG',
        };
  const autoEnv = command.auto ? prefix + '_AUTO' : undefined;
  const envs = new Set<string>();
  function reserve(name: string) {
    if (envs.has(name)) throw new Error('duplicate environment variable: ' + name);
    envs.add(name);
  }
  if (debug) reserve(debug.env);
  if (autoEnv) reserve(autoEnv);
  const shorts = new Set(['h', 'V']);
  let positional: string | undefined;
  const globals = cli.globals ?? {};
  const settings =
    cli.configuration &&
    new Set(Object.keys(cli.configuration).map((label) => label.split(' ')[0]));
  for (const [name, option] of Object.entries(globals)) {
    if (Object.hasOwn(command.options, name)) throw new Error('duplicate option: ' + name);
    if (('positional' in option && option.positional) || minimum(option))
      throw new Error('global options must be optional flags: ' + name);
  }
  if (command.json) reserve(prefix + '_JSON');
  const options = Object.entries({ ...command.options, ...globals })
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, option]) => {
      if (
        !/^[a-z][a-z0-9-]*$/.test(name) ||
        (command.json && name === 'no-json') ||
        ['auto', 'help', 'version', 'json', 'debug'].includes(name)
      )
        throw new Error('invalid option name: ' + name);
      const position = 'positional' in option && option.positional;
      if (settings && position !== 'only') {
        const flag = '--' + name;
        const negative = '--no-' + name;
        if (settings.has(flag))
          throw new SettingsConflict('option conflicts with settings flag: ' + flag);
        if (option.type === 'boolean' && settings.has(negative))
          throw new SettingsConflict('option conflicts with settings flag: ' + negative);
      }
      if (position) {
        if (positional) throw new Error('only one positional input is supported');
        positional = name;
      }
      if (
        option.type === 'list' &&
        option.minItems !== undefined &&
        (!Number.isSafeInteger(option.minItems) || option.minItems < 0)
      )
        throw new Error('invalid minItems for ' + name);
      if (option.short !== undefined) {
        if (position === 'only' || !/^[a-zA-Z0-9]$/.test(option.short) || shorts.has(option.short))
          throw new Error('invalid or duplicate short option for ' + name);
        shorts.add(option.short);
      }
      const env = option.env === true ? prefix + '_' + key(name) : option.env || undefined;
      if (env) reserve(env);
      const metavar =
        option.type === 'boolean'
          ? ''
          : '<' + (option.metavar ?? (option.type === 'list' ? 'value' : option.type)) + '>';
      const flag = '--' + name + (metavar ? ' ' + metavar : '');
      const label =
        position === 'only'
          ? metavar + (option.type === 'list' ? '...' : '')
          : (option.short ? '-' + option.short + ', ' : '') + flag;
      return {
        name,
        option,
        env,
        metavar,
        flag,
        label,
        position,
        global: Object.hasOwn(globals, name),
      };
    });
  for (const form of command.forms ?? []) {
    const names = [...form.required, ...form.optional];
    if (
      !form.required.length ||
      options.some((o) => minimum(o.option) > 0 && !form.required.includes(o.name)) ||
      names.length !== new Set(names).size ||
      names.some((n) => !Object.hasOwn(command.options, n))
    )
      throw new Error('invalid options in form: ' + form.outcome);
  }
  if (command.forms && (!command.forms.length || positional))
    throw new Error('forms require named options');
  return {
    options,
    debug,
    positional,
    autoEnv,
    jsonEnv: command.json ? prefix + '_JSON' : undefined,
  };
}

export type Metadata = ReturnType<typeof describe>;
export type Field = Metadata['options'][number];

export function minimum(option: Option) {
  return option.type === 'list'
    ? (option.minItems ?? 0)
    : option.type === 'string' && option.required
      ? 1
      : 0;
}
