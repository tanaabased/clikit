type Option = {
  description: string;
  env?: string;
} & (
  | { type: 'string'; default: string; choices?: readonly string[] }
  | { type: 'number'; default: number; min?: number; max?: number }
  | { type: 'boolean'; default: boolean }
  | { type: 'list'; default: readonly string[] }
);

export type Options = Record<string, Option>;
export type Values<O extends Options> = {
  [K in keyof O]: Extract<Option, { type: O[K]['type'] }>['default'];
};

export interface Command<O extends Options = Options> {
  name: string;
  description: string;
  options: O;
  examples?: readonly { command: string; outcome: string }[];
  version?: string | (() => string);
  debug?: { namespace: string; env?: string };
  json?: boolean;
}
