import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

import { version } from '../package.json';

rmSync('dist', { recursive: true, force: true });
execFileSync('bun', ['run', '--bun', 'tsc', '-p', 'tsconfig.build.json'], { stdio: 'inherit' });

mkdirSync('dist/starters');
for (const [name, marker, mode] of [
  ['items.sh', 'SCRIPT_VERSION=""', 0o755],
  ['items.ps1', "$SCRIPT_VERSION = ''", 0o644],
] as const) {
  const source = readFileSync('starters/' + name, 'utf8');
  if (source.split(marker).length !== 2) throw new Error('expected one version marker in ' + name);
  const stamped = source.replace(marker, marker.slice(0, -1) + version + marker.slice(-1));
  writeFileSync('dist/starters/' + name, stamped, { mode });
}
