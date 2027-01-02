import type { Command, Context, Definition, HandlerSource } from '../command.js';
import type { Options } from '../input/options.js';
import { describe, key, settingWidth } from '../input/definition.js';
import { UsageError } from '../input/parse.js';
import { namespace } from './namespace.js';

type Metadata = Definition['command'];
// Each leaf may have different option and result types. Only dispatch calls the handler.
type Handler<C> = Pick<Command<Options, unknown>, 'format'> & { run(context: C): unknown };
type Loaded = HandlerSource<Options, unknown>;
type Executable<C = Context<Options>> =
  (Handler<C> & { load?: never }) | { load(): Loaded; run?: never; format?: never };
type Group<T> = Pick<
  Metadata,
  'aliases' | 'usage' | 'environment' | 'examples' | 'notes' | 'fullHelp'
> & {
  description?: Metadata['description'];
  commands: Readonly<Record<string, Group<T> | (Metadata & T)>>;
};
type Settings = Pick<
  Definition,
  'name' | 'debug' | 'envPrefix' | 'version' | 'theme' | 'globals'
> & { json?: boolean; auto?: boolean };
/** register commands, nested groups and aliases by route segment. */
export type CommandTree<C extends Context<Options> = Context<Options>> = Group<
  Executable<C>
>['commands'];
/** share settings and global flags across a command tree. */
export type MultiCli = Settings & Group<Executable>;
export type Catalog = Settings &
  Group<unknown> &
  Pick<Definition, 'configuration' | 'configurationHelp'>;
/** store command metadata and route indexes without executable code. */
export type CommandManifest = Catalog & {
  schema: 1;
  routes: Record<string, Record<string, string>>;
};
/** pair a trusted manifest with a loader for the selected command. */
export type CachedCli = CommandManifest & { load(path: readonly string[]): Loaded };
export type Source = Definition | MultiCli | Catalog | CommandManifest;
type Parent = Group<unknown>;

export function routeIndex(group: Parent) {
  const result: Record<string, string> = Object.create(null);
  for (const [key, node] of Object.entries(group.commands)) {
    for (const spelling of [key, ...(node.aliases ?? [])]) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(spelling)) throw new Error('invalid command: ' + spelling);
      if (Object.hasOwn(result, spelling)) throw new Error('duplicate command: ' + spelling);
      result[spelling] = key;
    }
  }
  if (!Object.keys(result).length) throw new Error('expected at least one command');
  return result;
}

function index(root: Catalog | CommandManifest, group: Parent, path: readonly string[]) {
  if (!('schema' in root)) return routeIndex(group);
  if (root.schema !== 1) throw new Error('unsupported command manifest');
  const names = root.routes[path.join(' ')];
  if (!names) throw new Error('missing route index');
  return names;
}

function scoped(
  root: Catalog | CommandManifest,
  node: Parent | Metadata,
  path: string[],
): Definition {
  const prefix = root.envPrefix ?? key(root.name);
  const command: Metadata =
    'commands' in node
      ? {
          description: node.description ?? '',
          options: {},
          usage: node.usage,
          examples: node.examples,
          notes: node.notes,
          environment: node.environment,
          fullHelp: node.fullHelp,
          aliases: node.aliases,
        }
      : node;
  return {
    name: [root.name, ...path].join(' '),
    path,
    globals: root.globals,
    configuration: root.configuration,
    configurationHelp: root.configurationHelp,
    theme: root.theme,
    version: root.version,
    envPrefix: prefix,
    debug:
      root.debug === false
        ? false
        : { env: root.debug?.env, namespace: namespace(root.debug?.namespace ?? root.name, path) },
    children: 'commands' in node ? node.commands : undefined,
    command: { ...command, auto: root.auto || command.auto, json: root.json || command.json },
  };
}

export class RouteError extends UsageError {
  constructor(
    message: string,
    readonly scope: Definition,
  ) {
    super(message);
  }
}

// Consume only root flags before the leaf. The ordinary parser owns the leaf's entire tail.
export function route(root: Source, args: readonly string[]) {
  if ('command' in root) {
    if ('commands' in root) throw new Error('choose command or commands');
    return { cli: root, argv: args };
  }
  if (!root.name.trim()) throw new Error('expected a CLI name');
  const path: string[] = [];
  const argv: string[] = [];
  let node: Parent | Metadata = root;
  const flags = new Map<string, boolean>();
  for (const f of describe(scoped(root, root, [])).options) {
    flags.set('--' + f.name, f.option.type !== 'boolean');
    if (f.option.type === 'boolean' && !Object.hasOwn(root.globals ?? {}, 'no-' + f.name))
      flags.set('--no-' + f.name, false);
    if (f.option.short) flags.set('-' + f.option.short, f.option.type !== 'boolean');
  }
  if (root.debug !== false) flags.set('--debug', false);
  if (root.json) {
    flags.set('--json', false);
    flags.set('--no-json', false);
  }
  if (root.auto) flags.set('--auto', false);
  let i = 0;
  let names = index(root, root, path);
  while ('commands' in node) {
    const token = args[i++];
    const current = () => scoped(root, node, path);
    if (token === undefined || ['-h', '--help', '-V', '--version'].includes(token))
      return { cli: current(), argv: [...argv, token ?? '-h'] };
    if (token.startsWith('-')) {
      const width = settingWidth('configuration' in root ? root.configuration : undefined, token);
      if (width) {
        i += width - 1;
        continue;
      }
      const flag = token.split('=', 1)[0]!;
      if (!flags.has(flag)) throw new RouteError('unknown option ' + flag, current());
      argv.push(token);
      if (flags.get(flag) && !token.includes('=')) {
        const value = args[i++];
        if (
          value === undefined ||
          (/^-[^-]/.test(value) && !Number.isFinite(Number(value))) ||
          value.startsWith('--')
        )
          throw new RouteError(flag + ' requires a value', current());
        argv.push(value);
      }
      continue;
    }
    const canonical = Object.hasOwn(names, token) ? names[token] : undefined;
    if (!canonical || !Object.hasOwn(node.commands, canonical))
      throw new RouteError('unknown command ' + token, current());
    path.push(canonical);
    node = node.commands[canonical]!;
    if ('commands' in node) names = index(root, node, path);
  }
  return { cli: scoped(root, node, path), argv: [...argv, ...args.slice(i)] };
}

export function select(root: Source, path: readonly string[] = []) {
  if ('command' in root && !path.length) return route(root, []).cli;
  if (path.some((s) => s.startsWith('-'))) throw new Error('expected a command path');
  const { cli } = route(root, path);
  if ((cli.path?.length ?? 0) !== path.length) throw new Error('unexpected command path');
  return cli;
}
