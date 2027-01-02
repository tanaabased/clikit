import { defineCommand } from '@tanaab/clikit';
import { target, inspect, dryRun } from './shared.js';
import syncNote from './sync.md' with { type: 'text' };

export const cache = {
  description: 'compare and reconcile managed plugin files',
  commands: {
    check: defineCommand({
      description: 'report cache drift without writes',
      options: inspect,
      examples: [
        {
          outcome: 'report differences as JSON',
          command: 'codex-tools cache check --repo-root ./plugin --json',
        },
      ],
      load: () => import('./plan.js'),
    }),
    sync: defineCommand({
      description: 'bring the managed cache in sync with the source',
      options: { ...target, 'dry-run': dryRun },
      examples: [
        {
          outcome: 'preview file changes',
          command: 'codex-tools cache sync --repo-root ./plugin --dry-run',
        },
      ],
      notes: [syncNote],
      load: () => import('./plan.js'),
    }),
  },
  examples: [
    { outcome: 'preview the changes before syncing', command: 'codex-tools cache sync --dry-run' },
  ],
};
