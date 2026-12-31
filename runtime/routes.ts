import type { Definition } from '../command.js';

// Metadata for the next level. Only a single root command is executable today.
export type CommandTree = {
  readonly [segment: string]:
    (Definition['command'] & { run(context: never): unknown }) | { commands: CommandTree };
};

export function namespace(root: string, path: readonly string[] = []) {
  return [root, ...path].join(':').toLowerCase();
}
