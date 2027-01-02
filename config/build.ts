import { resolve } from 'node:path';
import type { Command, LazyCommand } from '../command.js';
import type { Options } from '../input/options.js';
import { createManifest } from '../help/manifest.js';
import {
  select,
  type CachedCli,
  type Catalog,
  type MultiCli,
  type CommandTree,
} from '../runtime/routes.js';
import { catalog, type Entry } from './cache.js';
import { freeze, mergeFields } from './merge.js';
import { readSources, staticSources } from './sources.js';
import type {
  BuiltCli,
  CliSource,
  CommandProvider,
  Data,
  Layer,
  Settings,
  ConfiguredTree,
  Reader,
} from './types.js';

function register(
  names: Map<string, string>,
  commands: Entry['catalog']['commands'],
  label: string,
) {
  for (const [name, command] of Object.entries(commands)) {
    for (const key of [name, ...(command.aliases ?? [])]) {
      if (names.has(key))
        throw new Error('duplicate command: ' + key + ' in ' + names.get(key) + ' and ' + label);
      names.set(key, label);
    }
  }
}

function registry<T>(objects: { label: string; item: Layer<T> }[]) {
  const providers = new Map<string, CommandProvider>();
  const commands: Record<string, CommandTree[string]> = Object.create(null);
  const names = new Map<string, string>();
  for (const { label, item } of objects.toReversed()) {
    register(names, item.commands ?? {}, label);
    Object.assign(commands, item.commands);
    for (const [key, provider] of Object.entries(item.providers ?? {})) {
      if (providers.has(key)) throw new Error('duplicate command provider: ' + key);
      providers.set(key, provider);
    }
  }
  return { providers, commands, names };
}

function definition<T>(
  defaults: Layer<T>,
  name: string,
  commands: CommandTree,
  { configuration, configurationHelp }: Pick<Catalog, 'configuration' | 'configurationHelp'> = {},
  settings: Partial<Settings> = defaults,
) {
  const { envPrefix, version, debug, theme, auto, json } = settings;
  return {
    name,
    envPrefix,
    version,
    debug,
    theme,
    auto,
    json,
    commands,
    configuration,
    configurationHelp,
    globals: defaults.globals,
    description: defaults.description,
    notes: defaults.notes,
    examples: defaults.examples,
    usage: defaults.usage,
    fullHelp: defaults.fullHelp,
    environment: defaults.environment,
  } satisfies MultiCli & Catalog;
}

// Contextually type inline handlers first, while accepting existing typed command maps.
/** assemble a CLI from sources listed in descending order of priority. */
export function buildCli<T = Data>(
  sources: readonly (Reader | Layer<T, ConfiguredTree<T>>)[],
): BuiltCli<T>;
export function buildCli<T = Data>(sources: readonly CliSource<T>[]): BuiltCli<T>;
export function buildCli<T = Data>(sources: readonly CliSource<T>[]): BuiltCli<T> {
  return {
    builtins(runtime) {
      const { defaults, name, objects, controls } = staticSources(sources, runtime);
      const { commands } = registry(objects);
      let control;
      try {
        control = controls();
      } catch {
        // Keep the root output settings available even for a malformed settings flag.
        return {
          cli: definition(defaults, name, commands),
          argv: runtime.argv ?? process.argv.slice(2),
        };
      }
      const cli = definition(defaults, name, commands, control);
      if (!Object.keys(commands).length) {
        // Provider-only launchers still have a root version and help.
        return { cli: { ...cli, schema: 1 as const, routes: { '': {} } }, argv: control.argv };
      }
      return { cli, argv: control.argv };
    },
    async prepare(runtime = {}) {
      const resolved = await readSources(sources, runtime);
      const { defaults, layers, objects, argv, name, configDir } = resolved;
      const { data, origin } = await mergeFields(layers, defaults.keyedArrays ?? []);
      const { providers, commands, names } = registry(objects);
      const { app = {}, ...shared } = data;
      const settings: Settings = freeze({
        name,
        envPrefix: defaults.envPrefix,
        version: defaults.version,
        cache: true,
        cacheRoot: resolve(configDir, 'cache'),
        commandSources: [],
        ...shared,
      });
      let parsed: Promise<Readonly<T>> | undefined;
      const config = {
        cli: settings,
        origin,
        app() {
          return (parsed ??= Promise.resolve()
            .then(() => (defaults.parseApp ? defaults.parseApp(app as Data) : (app as T)))
            .then(freeze));
        },
      };
      const base = definition(defaults, name, commands, resolved, settings);
      const builtins = Object.keys(commands).length ? createManifest(base) : undefined;
      const cache = await catalog(settings, providers, configDir, base);
      function assemble(entries: Entry[]): CachedCli {
        const taken = new Map(names);
        const owners = new Map<string, CommandProvider>();
        const tree = { ...builtins?.commands };
        const routes = { ...builtins?.routes };
        const root = { ...routes[''] };
        for (const { id, catalog } of entries) {
          register(taken, catalog.commands, id);
          for (const name of Object.keys(catalog.commands)) owners.set(name, providers.get(id)!);
          Object.assign(tree, catalog.commands);
          Object.assign(routes, catalog.routes);
          Object.assign(root, catalog.routes['']);
        }
        if (!taken.size) throw new Error('expected at least one command');
        routes[''] = root;
        return {
          ...base,
          schema: 1,
          commands: tree,
          routes,
          load(path) {
            const owner = owners.get(path[0]!);
            if (owner) return owner.load(path);
            const leaf = select(base, path).command as
              Command<Options, unknown> | LazyCommand<Options, unknown>;
            return 'load' in leaf ? leaf.load() : leaf;
          },
        };
      }
      const cli = assemble(cache.entries);
      return { cli, argv, config, finish: () => cache.finish(assemble) };
    },
  };
}
