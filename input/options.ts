import type { Block } from '../command.js';

export type Option = {
  description: string;
  help?: Block;
  short?: string;
  env?: boolean | string;
} & (
  | { type: 'boolean'; default: boolean }
  | { type: 'string'; default: string; metavar?: string; choices?: readonly string[] }
  | { type: 'number'; default: number; metavar?: string; min?: number; max?: number }
  | {
      type: 'list';
      default: readonly string[];
      metavar?: string;
      positional?: boolean | 'only';
      minItems?: number;
    }
);

export type Options = Record<string, Option>;
export type Values<O extends Options> = {
  readonly [K in keyof O]: Extract<Option, { type: O[K]['type'] }>['default'];
};
