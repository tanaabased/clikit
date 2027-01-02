import type { Block } from '../command.js';

/** define a flag, positional input or both, including its validation and fallback. */
export type Option = {
  description: string;
  help?: Block;
  short?: string;
  env?: boolean | string;
} & (
  | { type: 'boolean'; default: boolean }
  | ({
      type: 'string';
      metavar?: string;
      choices?: readonly string[];
      positional?: true | 'only';
    } & ({ required: true; default?: never } | { required?: false; default?: string }))
  | { type: 'number'; default: number; metavar?: string; min?: number; max?: number }
  | {
      type: 'list';
      default: readonly string[];
      metavar?: string;
      positional?: boolean | 'only';
      minItems?: number;
    }
);

/** map option names to definitions for a command or shared flags. */
export type Options = Record<string, Option>;
/** derive the types of resolved values from an option map. */
export type Values<O extends Options> = {
  readonly [K in keyof O]: O[K] extends { type: 'string' }
    ? O[K] extends { required: true } | { default: string }
      ? string
      : string | undefined
    : Extract<Option, { type: O[K]['type'] }>['default'];
};
