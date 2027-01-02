import type { Context, Runtime } from '../command.js';
import type { Options } from '../input/options.js';
import type { CachedCli, Catalog, CommandTree, MultiCli } from '../runtime/routes.js';

type MaybePromise<T> = T | Promise<T>;
export type Data = Record<string, unknown>;

/** discover command metadata separately from loading the selected handler. */
export interface CommandProvider {
  discover(): MaybePromise<Catalog['commands']>;
  revision?(): MaybePromise<string>;
  load: CachedCli['load'];
}

export type Settings = Pick<
  MultiCli,
  'name' | 'theme' | 'debug' | 'envPrefix' | 'version' | 'json' | 'auto'
> & {
  cache: boolean;
  cacheRoot: string;
  commandSources: readonly string[];
};

export interface Config<T> {
  readonly cli: Readonly<Settings>;
  app(): Promise<Readonly<T>>;
  origin(field: string): string | undefined;
}
/** read shared settings and lazily validate product settings in a handler. */
export type ConfigContext<O extends Options, T = Data> = Context<O> & { config: Config<T> };

export type ConfiguredTree<T> = CommandTree<ConfigContext<Options, T>>;
export type Layer<T, Tree = ConfiguredTree<T> | CommandTree> = Partial<
  Omit<MultiCli, 'commands'> & Settings
> & {
  commands?: Tree;
  configDir?: string;
  app?: Data;
  parseApp?(data: Data): MaybePromise<T>;
  providers?: Readonly<Record<string, CommandProvider>>;
  keyedArrays?: readonly string[];
  paths?: readonly string[];
};
export type Mapping = Readonly<Record<string, string>>;
export type Reader =
  | { kind: 'env' | 'flags'; fields: Mapping }
  | { kind: 'file'; path: string }
  | { kind: 'user' | 'system' | 'managed' | 'explicit' };
/** supply settings, commands or a reader for one configuration layer. */
export type CliSource<T = Data> = Layer<T> | Reader;

/** pass the configured CLI to `run` or prepare it for a custom renderer. */
export interface BuiltCli<T = Data> {
  /** Inspect static commands without reading settings or discovering providers. */
  builtins?(runtime: Runtime): { cli: Catalog; argv: readonly string[] };
  prepare(runtime?: Runtime): Promise<{
    cli: CachedCli;
    config: Config<T>;
    argv: readonly string[];
    finish(): Promise<void>;
  }>;
}
