import type { Definition } from '../command.js';
import type { Option } from './options.js';
import { namespace } from '../runtime/routes.js';

function key(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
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
  const options = Object.entries(command.options)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, option]) => {
      if (
        !/^[a-z][a-z0-9-]*$/.test(name) ||
        ['auto', 'help', 'version', 'json', 'debug'].includes(name)
      )
        throw new Error('invalid option name: ' + name);
      const position = option.type === 'list' && option.positional;
      if (position) {
        if (positional) throw new Error('only one positional list is supported');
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
          ? metavar + '...'
          : (option.short ? '-' + option.short + ', ' : '') + flag;
      return { name, option, env, metavar, flag, label, position };
    });
  for (const form of command.forms ?? []) {
    const names = [...form.required, ...form.optional];
    if (
      !form.required.length ||
      names.length !== new Set(names).size ||
      names.some((n) => !Object.hasOwn(command.options, n))
    )
      throw new Error('invalid options in form: ' + form.outcome);
  }
  if (command.forms && (!command.forms.length || positional))
    throw new Error('forms require named options');
  return { options, debug, positional, autoEnv };
}

export type Metadata = ReturnType<typeof describe>;
export type Field = Metadata['options'][number];

export function minimum(option: Option) {
  return option.type === 'list' ? (option.minItems ?? 0) : 0;
}
