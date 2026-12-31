import { defineCommand } from '@tanaab/clikit';

const config = {
  type: 'string',
  positional: 'only',
  metavar: 'config',
  description: 'select a Cloud or skill config file',
  help: 'use `cloud.config.js` or `build.config.js`. omit to discover it from the current directory.',
} as const;

export const cloud = {
  description: 'prepare and verify Cloud skills',
  commands: {
    package: defineCommand({
      description: 'prepare selected skills in a fresh checkout',
      options: { config },
      notes: ['packaging changes the checkout. start from a fresh copy if it fails.'],
      examples: [
        {
          outcome: 'prepare one skill',
          command: 'codex-tools cloud package skills/writer/build.config.js',
        },
      ],
      load: () => import('./plan.js'),
    }),
    verify: defineCommand({
      description: 'verify skills in an extracted release',
      options: {
        config,
        package: {
          type: 'string',
          required: true,
          metavar: 'directory',
          description: 'select the extracted package directory',
        },
      },
      examples: [
        {
          outcome: 'check the extracted files without changing them',
          command: 'codex-tools cloud verify --package ./unpacked/package',
        },
      ],
      notes: ['use the **same checkout** and configuration you used to package the skills.'],
      load: () => import('./plan.js'),
    }),
  },
  examples: [
    { outcome: 'show what verification requires', command: 'codex-tools cloud verify -h' },
  ],
};
