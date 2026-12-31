import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export function sourceVersion(): string {
  const root = new URL('../', import.meta.url);
  if (!existsSync(new URL('.git', root))) return '';
  try {
    return execFileSync('git', ['describe', '--tags', '--match', 'v[0-9]*', '--always'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}
