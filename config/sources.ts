import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import type { Runtime } from '../command.js';
import { key } from '../input/definition.js';
import { switchValue } from '../input/parse.js';
import { record, safeKey } from './merge.js';
import type { CliSource, Data, Layer, Mapping, Reader, Sources } from './types.js';

/** choose which flags, environment variables and settings files to read. */
export const source = {
  flags: (fields: Mapping = {}): Reader => ({ kind: 'flags', fields }),
  env: (fields: Mapping = {}): Reader => ({ kind: 'env', fields }),
  file: (path: string): Reader => ({ kind: 'file', path }),
  explicit: (): Reader => ({ kind: 'explicit' }),
  user: (): Reader => ({ kind: 'user' }),
  managed: (): Reader => ({ kind: 'managed' }),
  system: (): Reader => ({ kind: 'system' }),
};

function assign(data: Data, path: string, value: unknown) {
  const parts = path.split('.');
  const name = parts.pop()!;
  safeKey(name);
  for (const part of parts) {
    safeKey(part);
    const child = (data[part] ??= {});
    if (!record(child)) throw new Error('conflicting setting: ' + path);
    data = child;
  }
  data[name] = value;
}

function bootstrap(argv: readonly string[], flags: Mapping | undefined, explicit: boolean) {
  const data: Data = {};
  const args: string[] = [];
  let file: string | undefined;
  let bypassCache = false;
  const configuration: Record<string, string> = {};
  if (explicit) configuration['--config <file>'] = 'read CLI settings from a JSON or YAML file.';
  if (flags) {
    configuration['--no-cache'] =
      'discover commands without cache reads or writes. use `--no-cache=false` to follow configured policy.';
    for (const [name, path] of Object.entries(flags)) {
      if (
        !/^[a-z][a-z0-9-]*$/.test(name) ||
        [
          'cache',
          'no-cache',
          'cache-root',
          'refresh-cache',
          'config',
          'version',
          'help',
          'auto',
          'debug',
          'json',
        ].includes(name) ||
        path === 'cacheRoot'
      )
        throw new Error('invalid settings flag: --' + name);
      configuration['--' + name + ' <value>'] = 'set `' + path + '` for this run.';
    }
  }
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (token === '--') {
      args.push(...argv.slice(i));
      break;
    }
    const [flag] = token.split('=', 1);
    const name = flag!.slice(2);
    const value = () => {
      const raw = flag === token ? argv[++i] : token.slice(flag!.length + 1);
      if (!raw || (flag === token && raw.startsWith('-')))
        throw new Error(flag + ' requires a value');
      return raw;
    };
    if (explicit && flag === '--config') file = value();
    else if (flags && flag === '--no-cache') {
      const bypass = token === flag || switchValue(token.slice(flag.length + 1));
      if (bypass === undefined) throw new Error('expected on or off for --no-cache');
      bypassCache = bypass;
    } else if (flags && token.startsWith('--') && Object.hasOwn(flags, name))
      assign(data, flags[name]!, value());
    else args.push(token);
  }
  return {
    argv: args,
    bypassCache,
    data,
    file,
    configuration: Object.keys(configuration).length ? configuration : undefined,
  };
}

async function read(path: string, optional: boolean) {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    if (optional && (error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  const json = /\.json$/i.test(path);
  try {
    if (json) return JSON.parse(text);
    const { load } = await import('js-yaml');
    return load(text, { maxAliases: 0 }) ?? {};
  } catch (error) {
    // Parser excerpts can include credentials from unrelated settings.
    throw new Error(json ? 'invalid JSON' : 'invalid YAML', { cause: error });
  }
}

function normalize(
  value: unknown,
  defaults: Data,
  base: string,
  paths: readonly string[],
  prefix = '',
): Data {
  if (!record(value)) throw new Error('expected an object at ' + (prefix || 'root'));
  const data: Data = {};
  for (const [raw, input] of Object.entries(value)) {
    safeKey(raw);
    const camel = raw.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    const name = Object.hasOwn(defaults, camel) || paths.includes(prefix + camel) ? camel : raw;
    safeKey(name);
    const path = prefix + name;
    if (Object.hasOwn(data, name)) throw new Error('ambiguous setting: ' + path);
    if (paths.includes(path)) {
      if (typeof input !== 'string' || !input) throw new Error('expected a path for ' + path);
      data[name] = resolve(base, input);
    } else if (record(input)) {
      const nested = defaults[name];
      data[name] = normalize(input, record(nested) ? nested : {}, base, paths, path + '.');
    } else data[name] = input;
  }
  return data;
}

const fields = ['theme', 'cache', 'cacheRoot', 'commandSources', 'app', 'debug', 'json', 'auto'];

function environment(fields: Mapping) {
  return { CACHE: 'cache', CACHE_ROOT: 'cacheRoot', ...fields };
}

// Describe the declared hierarchy without exposing local paths or resolved values.
function describeSources<T>(sources: readonly CliSource<T>[], prefix: string) {
  const order: string[] = [];
  const mappings: string[] = [];
  for (const item of sources) {
    if (!('kind' in item)) {
      if (item === sources.at(-1)) order.push('defaults');
      else if (fields.some((key) => Object.hasOwn(item, key))) order.push('launcher settings');
      continue;
    }
    const labels = {
      flags: 'settings flags',
      explicit: '`--config`',
      env: 'environment',
      file: 'required file',
      user: 'user `config.yaml`',
      managed: 'managed `config.json`',
      system: 'system `config.yaml`',
    };
    order.push(labels[item.kind]);
    if (item.kind === 'env') {
      for (const [suffix, path] of Object.entries(environment(item.fields)))
        mappings.push('`' + prefix + '_' + suffix + '` sets `' + path + '`.');
    }
  }
  return ['highest priority first: ' + order.join(', ') + '.', ...mappings].join('\n\n');
}

function validate(data: Data) {
  for (const name of Object.keys(data)) {
    const value = data[name];
    if (!fields.includes(name)) throw new Error('unknown setting: ' + name);
    if (['cache', 'json', 'auto'].includes(name)) {
      const bool = typeof value === 'string' ? switchValue(value) : value;
      if (typeof bool !== 'boolean') throw new Error('expected a boolean for ' + name);
      data[name] = bool;
    } else if (name === 'commandSources') {
      if (
        !Array.isArray(value) ||
        value.some((x) => typeof x !== 'string' || !x) ||
        new Set(value).size !== value.length
      )
        throw new Error('expected distinct provider names in command-sources');
    } else if (name === 'theme') {
      if (!record(value)) throw new Error('expected an object for theme');
      for (const [role, color] of Object.entries(value)) {
        if (
          !['primary', 'secondary', 'success', 'warning', 'error'].includes(role) ||
          typeof color !== 'string' ||
          !/^#[0-9a-fA-F]{6}$|^(green|red|yellow)$/.test(color)
        )
          throw new Error('invalid theme.' + role);
      }
    } else if (name === 'debug' && value !== false) {
      if (
        !record(value) ||
        Object.entries(value).some(
          ([k, v]) => !['namespace', 'env'].includes(k) || typeof v !== 'string',
        )
      )
        throw new Error('invalid debug settings');
    } else if (name === 'app' && !record(value)) throw new Error('expected an object for app');
  }
}

export function staticSources<T>(sources: Sources<T>, runtime: Runtime) {
  const defaults = sources.at(-1) as Layer<T> | undefined;
  if (
    !defaults ||
    'kind' in defaults ||
    !defaults.name ||
    !/^[-a-zA-Z0-9_][-.a-zA-Z0-9_]*$/.test(defaults.name)
  )
    throw new Error('end the source list with a named CLI definition');
  const name = defaults.name;
  const prefix = defaults.envPrefix ?? key(name);
  const env = runtime.env ?? process.env;
  const readers = sources.filter((s): s is Reader => 'kind' in s);
  const flags = readers.find((s) => s.kind === 'flags');
  if (readers.filter((s) => s.kind === 'flags').length > 1) throw new Error('use one flags source');
  const controls = () => ({
    ...bootstrap(
      runtime.argv ?? process.argv.slice(2),
      flags && 'fields' in flags ? flags.fields : undefined,
      readers.some((s) => s.kind === 'explicit'),
    ),
    configurationHelp: readers.length ? describeSources(sources, prefix) : undefined,
  });
  const objects = sources.flatMap((item, i) =>
    'kind' in item
      ? []
      : [
          {
            label: i === sources.length - 1 ? 'defaults' : 'source ' + (i + 1),
            item,
          },
        ],
  );
  return { defaults, name, prefix, env, readers, controls, objects };
}

export async function readSources<T>(sources: Sources<T>, runtime: Runtime) {
  const { defaults, name, prefix, env, readers, controls, objects } = staticSources(
    sources,
    runtime,
  );
  const control = controls();
  const configDir = resolve(
    defaults.configDir ||
      (readers.some((s) => s.kind === 'env') && env[prefix + '_CONFIG_DIR']) ||
      resolve(homedir(), '.' + name),
  );
  const system =
    process.platform === 'win32'
      ? (env.ProgramData ?? resolve(homedir(), 'AppData', 'Local'))
      : '/etc';
  const files = {
    system: resolve(system, name, 'config.yaml'),
    user: resolve(configDir, 'config.yaml'),
    managed: resolve(configDir, 'config.json'),
  };
  const loaded = new Map<string, unknown>();
  const layers: { label: string; data: Data }[] = [];
  const schema = { commandSources: [], cacheRoot: '', app: defaults.app ?? {} };
  const paths = ['cacheRoot', ...(defaults.paths ?? [])];
  for (const [i, item] of sources.entries()) {
    let label =
      'kind' in item
        ? String(item.kind)
        : i === sources.length - 1
          ? 'defaults'
          : 'source ' + (i + 1);
    let base = process.cwd();
    let data: unknown;
    try {
      if (!('kind' in item)) {
        if (i !== sources.length - 1) {
          for (const field of Object.keys(item)) {
            if (!fields.includes(field) && field !== 'commands' && field !== 'providers')
              throw new Error(field + ' belongs on the final CLI definition');
          }
        }
        data = Object.fromEntries(
          Object.entries(item).filter(([k, v]) => fields.includes(k) && v !== undefined),
        );
      } else if (item.kind === 'flags') data = control.data;
      else if (item.kind === 'env') {
        const values: Data = {};
        for (const [suffix, target] of Object.entries(environment(item.fields))) {
          const raw = env[prefix + '_' + suffix];
          if (raw !== undefined) assign(values, target, raw);
        }
        data = values;
      } else {
        const file =
          item.kind === 'file'
            ? item.path
            : item.kind === 'explicit'
              ? control.file
              : files[item.kind];
        if (file === undefined) continue;
        label = resolve(file);
        base = dirname(label);
        const optional = item.kind !== 'file' && item.kind !== 'explicit';
        if (!loaded.has(label)) loaded.set(label, await read(label, optional));
        data = loaded.get(label);
        if (data === undefined) {
          if (optional) continue;
          throw new Error('missing file');
        }
      }
      const normalized = normalize(data, schema, base, paths);
      validate(normalized);
      layers.push({ label, data: normalized });
    } catch (error) {
      throw new Error(label + ': ' + (error as Error).message, { cause: error });
    }
  }
  // --no-cache is an invocation control even when another layer sets cache: true.
  if (control.bypassCache) layers.unshift({ label: 'flags', data: { cache: false } });
  return {
    name,
    configDir,
    defaults,
    layers,
    objects,
    argv: control.argv,
    configuration: control.configuration,
    configurationHelp: control.configurationHelp,
  };
}
