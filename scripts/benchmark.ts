import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { CommandManifest } from '../index.js';
import { createManifest } from '../docs.js';

const sizes = [10, 1000, 1500];
mkdirSync('.temp', { recursive: true });
const dir = mkdtempSync('.temp/benchmark-');

async function measure(size: number) {
  const start = performance.now();
  const child = Bun.spawn([process.execPath, 'run.mjs', String(size)], {
    cwd: dir,
    stdout: 'pipe',
    stderr: 'inherit',
  });
  const reader = child.stdout.getReader();
  const first = await reader.read();
  const elapsed = performance.now() - start;
  assert.equal(new TextDecoder().decode(first.value), 'task0\n');
  assert.equal(await child.exited, 0);
  return elapsed;
}

try {
  writeFileSync(
    join(dir, 'run.mjs'),
    `
    import {run} from '../../dist/index.js';
    const manifest = await Bun.file(process.argv[2]+'.json').json();
    process.exitCode = await run({
      ...manifest,
      load: ([name]) => import('./'+name+'.mjs'),
    },{argv:['task0'],env:{}});
  `,
  );
  const commands: Record<string, CommandManifest['commands'][string]> = {};
  const samples = new Map<number, number[]>();
  for (let i = 0; i < Math.max(...sizes); i++) {
    const name = 'task' + i;
    commands[name] = {
      description: 'inspect task ' + i,
      options: { path: { type: 'string', description: 'select a file', default: './one' } },
      notes: ['longer help text for ' + name + ' ' + 'abc '.repeat(160)],
    };
    writeFileSync(join(dir, name + '.mjs'), 'export function run(){return "' + name + '"}');
    if (sizes.includes(i + 1)) {
      writeFileSync(
        join(dir, i + 1 + '.json'),
        JSON.stringify(createManifest({ name: 'demo', commands })),
      );
      samples.set(i + 1, []);
    }
  }
  // Alternate the order and discard three warm-ups per size.
  for (let round = 0; round < 34; round++) {
    for (const size of round % 2 ? sizes : sizes.toReversed()) {
      const ms = await measure(size);
      if (round >= 3) samples.get(size)!.push(ms);
    }
  }
  process.stdout.write(
    [
      'Bun',
      Bun.version,
      process.platform,
      process.arch,
      '· median time to first output over 31 runs\n',
    ].join(' '),
  );
  for (const [size, times] of samples)
    process.stdout.write(
      size + ' commands ' + times.sort((a, b) => a - b)[15]!.toFixed(1) + ' ms\n',
    );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
