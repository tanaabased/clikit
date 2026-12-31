import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildCli, source, type CommandProvider } from '@tanaab/clikit/config';
import { builtins } from './builtins.js';

const cloud: CommandProvider = {
  revision: () =>
    String(statSync(new URL('./cloud.ts', import.meta.url), { bigint: true }).mtimeNs),
  async discover() {
    const { cloud } = await import('./cloud.js');
    return { cloud };
  },
  load(path) {
    if (!['cloud verify', 'cloud package'].includes(path.join(' ')))
      throw new Error('unknown Cloud command');
    return import('./plan.js');
  },
};

// Use checkout fixtures instead of reading or writing the user's Codex installation.
const defaults = {
  ...builtins,
  configDir: resolve(import.meta.dir, '../../.temp/codex-tools'),
  commands: {
    ...builtins.commands,
    status: { ...builtins.commands.status, load: () => import('./status.js') },
  },
  providers: { cloud },
  commandSources: ['cloud'],
  app: { profile: 'local' },
  parseApp(data: Record<string, unknown>) {
    if (typeof data.profile !== 'string') throw new Error('expected a profile name');
    return { profile: data.profile };
  },
};

export const configured = buildCli<{ profile: string }>([
  { cacheRoot: resolve(defaults.configDir, 'catalog') },
  source.flags({ profile: 'app.profile' }),
  source.explicit(),
  source.env({ PROFILE: 'app.profile' }),
  source.user(),
  source.managed(),
  defaults,
]);
