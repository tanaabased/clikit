import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';

function discover(entrypoint: string | undefined) {
  if (!entrypoint || !existsSync(entrypoint)) return;
  let dir = dirname(realpathSync(entrypoint));
  let version: string | undefined;
  while (true) {
    if (basename(dir) === 'node_modules') break;
    const manifest = join(dir, 'package.json');
    if (!version && existsSync(manifest)) {
      const pkg = JSON.parse(readFileSync(manifest, 'utf8'));
      if (typeof pkg.version === 'string') version = pkg.version;
    }
    if (existsSync(join(dir, '.git'))) {
      try {
        return execFileSync('git', ['describe', '--tags', '--match', 'v[0-9]*', '--always'], {
          cwd: dir,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
      } catch {
        break;
      }
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return version;
}

export function displayVersion(stamp?: string, entrypoint = process.argv[1]) {
  const version = stamp || discover(entrypoint) || '0.0.0-unreleased';
  return 'v' + version.replace(/^v+/, '');
}
