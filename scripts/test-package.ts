import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

import { name, version } from '../package.json';

const input = process.argv[2];
if (!input) throw new Error('pass the path to the packed tarball');
const archive = resolve(input);
const cwd = mkdtempSync(resolve(tmpdir(), 'clikit-'));
try {
  const files = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split('\n');
  const artwork = ['package/clikit-dark.png', 'package/clikit-light.png'];
  for (const path of artwork) assert.ok(files.includes(path), `missing ${path}`);
  for (const file of files) {
    if (artwork.includes(file)) continue;
    assert.match(file, /^package\/(dist\/|package\.json$|README\.md$|SECURITY\.md$|LICENSE$)/);
    assert.doesNotMatch(file, /\.spec\./);
  }
  execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', archive], {
    cwd,
    stdio: 'inherit',
  });
  const root = resolve(cwd, 'node_modules', name);
  const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  assert.equal(manifest.name, '@tanaab/clikit');
  assert.equal(manifest.version, version);
  const program = `
    import { run } from '@tanaab/clikit';
    import { renderMarkdown } from '@tanaab/clikit/docs';
    const command = {
      name:'check', description:'check the selected port', json:true,
      options:{port:{type:'number',default:8080,description:'select a port'}}
    } as const;
    if (!renderMarkdown(command).includes('8080')) throw new Error('missing port default');
    await run(command, ({port})=>port+1, String, ['--port','9000','--json']);
  `;
  writeFileSync(resolve(cwd, 'check.mts'), program);
  execFileSync(
    resolve('node_modules/.bin/tsc'),
    [
      '--ignoreConfig',
      '--strict',
      '--noEmit',
      '--module',
      'NodeNext',
      '--target',
      'ESNext',
      'check.mts',
    ],
    { cwd, stdio: 'inherit' },
  );
  for (const runtime of ['node', 'bun']) {
    assert.equal(execFileSync(runtime, ['check.mts'], { cwd, encoding: 'utf8' }), '9001\n');
  }
  for (const [executable, args, versionFlag, flags] of [
    [
      resolve(root, 'dist/starters/items.sh'),
      [],
      '--version',
      ['--json', '--debug', '--force=false'],
    ],
    [
      'pwsh',
      ['-NoProfile', '-File', resolve(root, 'dist/starters/items.ps1')],
      '-Version',
      ['-Json', '-Debug', '-Force:$false'],
    ],
  ] as const) {
    assert.equal(
      execFileSync(executable, [...args, versionFlag], { cwd, encoding: 'utf8' }).trim(),
      'v' + version,
    );
    const output = execFileSync(executable, [...args, ...flags], {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
      env: { ...process.env, TANAAB_ITEM: 'one, two,one', TANAAB_FORCE: '1' },
    });
    assert.deepEqual(JSON.parse(output), { count: 2 });
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
