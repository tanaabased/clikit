import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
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
    import { defineCommand, renderHelp, run } from '@tanaab/clikit';
    import { buildCli, source } from '@tanaab/clikit/config';
    import { createManifest, renderMarkdown } from '@tanaab/clikit/docs';
    const command = defineCommand({
      name: 'internal', description: 'check the selected port', json: true,
      options: {port: {type:'number', default:8080, env:true, description:'select a port'}},
      run({options}) { return options.port + 1; },
      format: String,
    });
    const cli = {name:'check', command};
    for (const text of [renderHelp(cli), renderHelp(cli, 'full'), renderMarkdown(cli)]) {
      if (!text.includes('8080') || text.includes('check internal')) throw new Error(text);
    }
    if (!renderMarkdown(cli).includes('CHECK_PORT')) throw new Error('missing variable');
    const tree = { name:'tool', commands:{ network:{ commands:{ check:command } } } };
    const manifest = createManifest(tree);
    if (!renderMarkdown(manifest, ['network','check']).includes('TOOL_PORT')) throw new Error('missing route');
    let out = '';
    const cached = { ...manifest, load: () => import('./handler.mts') };
    if (await run(cached, {argv:['network','check','--json'],env:{},stdout:s=>{out+=s}}) || out !== '8081\\n')
      throw new Error('cached dispatch failed: ' + out);
    const configured = buildCli<{profile:string}>([
      source.flags(), source.file('./profile.yaml'),
      {
        name: 'check', commands: { report: {
          description: 'print selected profile', options: {},
          async run({config}) { return (await config.app()).profile; },
        }},
        parseApp(data) { return {profile:String(data.profile)}; },
      }
    ]);
    const prepared = await configured.prepare({argv:['report']});
    renderMarkdown(prepared.cli);
    if (false) {
      // @ts-expect-error A prepared manual has no dispatch context.
      await run(prepared.cli);
      // @ts-expect-error Only the final definition accepts global options.
      buildCli([{ globals: {} }, tree]);
      // @ts-expect-error Only the final definition validates product data.
      buildCli([{ parseApp: () => ({}) }, tree]);
    }
    const existing = buildCli([tree]);
    if (!(await existing.prepare()).cli.commands.network) throw new Error('lost existing command');
    let report = '';
    if (await run(configured,{argv:['report','--no-cache'],env:{},stdout:text=>{report+=text}}) || report !== 'from-yaml\\n')
      throw new Error('configured dispatch failed: ' + report);
    if (await run(cli, {env:{CHECK_PORT:'8000'}})) throw new Error('check failed');
  `;
  writeFileSync(
    resolve(cwd, 'wrapper.mts'),
    `
    import { defineCommand, run } from '@tanaab/clikit';
    declare const process: { exitCode: number };
    process.exitCode = await run({
      name:'tools',
      commands:{exec:defineCommand({
        description:'inspect forwarded arguments', forward:'required', options:{},
        async run({forwarded, writeJsonLine, setExitCode}){
          await writeJsonLine(forwarded);
          setExitCode(7);
        },
      })},
    });
  `,
  );
  writeFileSync(
    resolve(cwd, 'package.json'),
    JSON.stringify({ name: 'consumer', version: '1.2.3' }),
  );
  writeFileSync(
    resolve(cwd, 'handler.mts'),
    `
    import type { Context } from '@tanaab/clikit';
    export function run({options}:Context<{port:{type:'number',default:8080,description:'select a port'}}>){
      return options.port + 1;
    }
  `,
  );
  writeFileSync(resolve(cwd, 'profile.yaml'), 'app:\n  profile: from-yaml\n');
  writeFileSync(resolve(cwd, 'check.mts'), program);
  execFileSync(
    resolve('node_modules/.bin/tsc'),
    [
      '--ignoreConfig',
      '--strict',
      '--allowImportingTsExtensions',
      '--noEmit',
      '--module',
      'NodeNext',
      '--target',
      'ESNext',
      'check.mts',
      'wrapper.mts',
    ],
    { cwd, stdio: 'inherit' },
  );
  writeFileSync(
    resolve(cwd, 'pipe.mjs'),
    `
    import {run} from '@tanaab/clikit';
    process.exitCode = await run({
      name:'pipe', command:{description:'stream',options:{},run(){return 'x'.repeat(2_000_000)}},
    },{drain(){process.stderr.write('drained\\n')}});
  `,
  );
  for (const runtime of ['node', 'bun']) {
    const pipe = spawnSync(
      'bash',
      ['-o', 'pipefail', '-c', '"$1" pipe.mjs | head -c 1', 'pipe', runtime],
      { cwd, encoding: 'utf8' },
    );
    assert.equal(pipe.status, 1, pipe.stderr);
    assert.equal(pipe.stdout, 'x');
    assert.match(pipe.stderr, /EPIPE.*\ndrained\n$/);
    assert.doesNotMatch(pipe.stderr, /Unhandled/);
    const invoke = (...args: string[]) =>
      execFileSync(runtime, ['check.mts', ...args], { cwd, encoding: 'utf8' });
    assert.equal(invoke('--port', '9000', '--json'), '9001\n');
    assert.equal(invoke(), '8001\n');
    assert.equal(invoke('--version'), 'v1.2.3\n');
    const forwarded = ['two words', '', '--help', '--json', '--'];
    const wrapper = spawnSync(runtime, ['wrapper.mts', 'exec', '--', ...forwarded], {
      cwd,
      encoding: 'utf8',
    });
    assert.equal(wrapper.status, 7, wrapper.stderr);
    assert.deepEqual(JSON.parse(wrapper.stdout), forwarded);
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
