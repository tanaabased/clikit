// A design sketch only. The root runner accepts one command today.
import { defineCommand, type CommandTree } from '@tanaab/clikit';

const sync = defineCommand({
  name: 'sync',
  description: 'preview a cloud sync.',
  options: { profile: { type: 'string', default: 'default', description: 'select a profile' } },
  run({ options }) {
    return { profile: options.profile };
  },
  format: ({ profile }) => 'sync ' + profile,
});

// codex tools cloud sync
export const codex = {
  name: 'codex',
  commands: { tools: { commands: { cloud: { commands: { sync } } } } } satisfies CommandTree,
};
