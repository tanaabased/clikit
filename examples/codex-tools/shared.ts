export const flag = (metavar: string, description: string, help?: string) =>
  ({
    type: 'string',
    metavar,
    description,
    env: true,
    help,
  }) as const;
export const source = {
  'repo-root': flag('path', 'select the plugin source', 'defaults to the current directory.'),
  'codex-home': flag(
    'path',
    'select the Codex home',
    'falls back to `CODEX_HOME`, then `~/.codex`.',
  ),
  marketplace: flag('name', 'select a marketplace'),
};
export const dryRun = {
  type: 'boolean',
  default: false,
  env: true,
  description: 'preview without writes or child processes',
} as const;
export const target = {
  ...source,
  'cache-path': flag('path', 'select a cache directory', 'defaults to the installed cache.'),
  'missing-target': {
    type: 'string',
    metavar: 'mode',
    description: 'choose how to handle a missing target',
    env: true,
    choices: ['require-installed', 'create'],
    default: 'require-installed',
  },
} as const;
export const inspect = {
  ...target,
  'absent-check': {
    type: 'string',
    metavar: 'mode',
    description: 'choose how to report an absent installation',
    env: true,
    choices: ['fail', 'neutral'],
    default: 'fail',
  },
} as const;
