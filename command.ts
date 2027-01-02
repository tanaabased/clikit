import type { Options, Values } from './input/options.js';

/** write help as Markdown or preserve exact spacing with `literal`. */
export type Block = string | { readonly literal: string };
/** keep preformatted text intact in terminal help and fence it in the manual. */
export function literal(text: string) {
  return { literal: text } as const;
}

type Color = `#${string}` | 'green' | 'yellow' | 'red';
/** override the colors used for actions, targets and diagnostics. */
export interface Theme {
  primary: Color;
  secondary: Color;
  success: Color;
  warning: Color;
  error: Color;
}

type Form<Key extends string> = {
  outcome: string;
  required: readonly Key[];
  optional: readonly Key[];
};

type Example = {
  name?: string;
  description?: Block;
  outcome: string;
  command: string;
};

/** explain a problem, its consequences and the steps to resolve it. */
export interface Diagnostic {
  message: string;
  reason?: string;
  impact?: string;
  steps?: readonly string[];
  link?: string;
}

/** read resolved input, style the result and report diagnostics from a handler. */
export interface Context<O extends Options> {
  options: Values<O>;
  /** Canonical route, excluding the executable and any alias spellings. */
  path: readonly string[];
  globals: Values<Options>;
  auto: boolean;
  json: boolean;
  forwarded: readonly string[];
  setExitCode(code: number): void;
  write(text: string): Promise<void>;
  writeJsonLine(value: unknown): Promise<void>;
  supplied: ReadonlySet<keyof O>;
  explicit: ReadonlySet<keyof O>;
  debug(message: string): void;
  warn(problem: string | Diagnostic): void;
  error(problem: string | Diagnostic): void;
  fail(problem: string | Diagnostic, code?: number): never;
  style: Record<
    'bold' | 'dim' | 'italic' | 'action' | 'target' | 'success' | 'warning' | 'error',
    (text: string) => string
  >;
}

/** pair a single handler with its options, help and optional result formatter. */
export interface Command<O extends Options, Result = string> {
  /** Internal identity only. The executable name comes from the CLI. */
  name?: string;
  aliases?: readonly string[];
  description: Block;
  options: O;
  forms?: readonly Form<keyof O & string>[];
  usage?: { quick?: Block; full?: Block };
  environment?: Readonly<Record<string, Block>>;
  examples?: readonly Example[];
  notes?: readonly Block[];
  fullHelp?: Block;
  forward?: boolean | 'required';
  json?: boolean;
  auto?: boolean;
  run(context: Context<O>): Result | Promise<Result>;
  format?(result: Result, context: Context<O>): string;
}

/** run one command under the executable name without a subcommand. */
export interface Cli<O extends Options, Result = string> {
  name: string;
  command: Command<O, Result>;
  theme?: Partial<Theme>;
  envPrefix?: string;
  debug?: false | { namespace?: string; env?: string };
  version?: string;
}

type Awaitable<T> = T | Promise<T>;
/** replace process arguments, environment, streams or error handling for one invocation. */
export interface Runtime {
  entrypoint?: string;
  interactive?: boolean;
  argv?: readonly string[];
  env?: Readonly<Record<string, string | undefined>>;
  stdout?(text: string): Awaitable<void>;
  stderr?(text: string): Awaitable<void>;
  onError?(error: unknown): Awaitable<Diagnostic & { code: number }>;
  drain?(): Awaitable<void>;
}

export type HandlerSource<O extends Options, R> = Awaitable<
  Command<O, R>['run'] | Pick<Command<O, R>, 'run' | 'format'>
>;

/** defer loading a handler and its formatter until validation succeeds. */
export type LazyCommand<O extends Options, R = string> = Omit<Command<O, R>, 'run' | 'format'> & {
  load(): HandlerSource<O, R>;
};

/** infer option and result types without running the command or loading its handler. */
export function defineCommand<const O extends Options, R = string>(
  command: Command<O, R>,
): Command<O, R>;
export function defineCommand<const O extends Options, R = string>(
  command: LazyCommand<O, R>,
): LazyCommand<O, R>;
export function defineCommand<const O extends Options, R = string>(
  command: Command<O, R> | LazyCommand<O, R>,
) {
  return command;
}

export type Definition = Omit<Cli<Options, unknown>, 'command'> & {
  command: Omit<Command<Options, unknown>, 'run' | 'format'>;
  children?: Readonly<Record<string, { description?: Block; aliases?: readonly string[] }>>;
  globals?: Options;
  configuration?: Readonly<Record<string, string>>;
  configurationHelp?: string;
  path?: readonly string[];
};
