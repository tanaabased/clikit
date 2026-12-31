import type { Context, Runtime } from '../command.js';
import type { Options } from '../input/options.js';
import type { CachedCli, Catalog, CommandTree, MultiCli } from '../runtime/routes.js';

type MaybePromise<T> = T | Promise<T>;
export type Data = Record<string, unknown>;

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
export type CliSource<T = Data> = Layer<T> | Reader;

export interface BuiltCli<T = Data> {
  prepare(runtime?: Runtime): Promise<{
    cli: CachedCli;
    config: Config<T>;
    argv: readonly string[];
    finish(): Promise<void>;
  }>;
}
