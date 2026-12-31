import { defineCommand, type MultiCli } from '@tanaab/clikit';
import { cache } from './cache.js';
import { cloud } from './cloud.js';
import { inspect, source, dryRun, flag } from './shared.js';

function installation(verb: 'install' | 'refresh') {
  return defineCommand({
    description:
      verb === 'install' ? 'install a local or npm plugin' : 'reinstall an enabled plugin',
    options: {
      source: {
        type: 'string',
        positional: 'only',
        metavar: 'source',
        description: 'use a local path or an npm: selector',
        help: 'omit to use `--repo-root` or the current directory.',
      },
      ...source,
      'marketplace-path': flag('file', 'select the local marketplace catalog'),
      'dry-run': dryRun,
    },
    examples: [
      {
        outcome: 'preview the local ' + verb,
        command: 'codex-tools ' + verb + ' ./plugin --dry-run',
      },
    ],
    notes: ['choose either a positional source or `--repo-root`.'],
    load: () => import('./plan.js'),
  });
}

export const cli = {
  name: 'codex-tools',
  description: 'install and inspect Codex plugins, reconcile caches and prepare Cloud skills.',
  json: true,
  commands: {
    install: installation('install'),
    refresh: installation('refresh'),
    status: defineCommand({
      aliases: ['doctor'],
      description: 'inspect installation and cache drift',
      options: inspect,
      examples: [
        { outcome: 'report the installation as JSON', command: 'codex-tools status --json' },
      ],
      load: () => import('./plan.js'),
    }),
    cache,
    cloud,
  },
  examples: [
    { outcome: 'inspect a local plugin', command: 'codex-tools status --repo-root ./plugin' },
    { outcome: 'show the available cache operations', command: 'codex-tools cache -h' },
  ],
} satisfies MultiCli;
