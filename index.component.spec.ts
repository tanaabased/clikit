import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { renderMarkdown } from './docs.js';
import { port } from './examples/port.js';
import { renderHelp } from './index.js';
import { parse } from './parse.js';

function invoke(...args: string[]) {
  return spawnSync('bun', ['examples/port.ts', ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      PORT: 'invalid',
      RUNNER_DEBUG: '1',
      FORCE_COLOR: '1',
      NO_COLOR: '',
    },
  });
}

describe('index', () => {
  it('should propagate a changed default to parsing, both views and the manual', () => {
    const changed = { ...port, options: { port: { ...port.options.port, default: 9876 } } };
    const input = parse(changed, [], {});
    assert(input.action === 'run');
    assert.equal(input.options.port, 9876);
    for (const text of [
      renderHelp(changed),
      renderHelp(changed, 'full'),
      renderMarkdown(changed),
    ]) {
      assert.match(text, /9876/);
      assert(!text.includes('8080'));
      assert(!text.includes('\x1b'));
    }
  });
  it('should show help before reading invalid configuration', () => {
    const quick = invoke('-h');
    assert.equal(quick.status, 0);
    assert(quick.stdout.includes('\x1b['));
    assert(!quick.stdout.includes('DESCRIPTION'));
    assert(invoke('--help').stdout.includes('DESCRIPTION'));
  });
  it('should keep diagnostics out of JSON and let explicit off win', () => {
    const args = ['--json', '--port', '5000'];
    const enabled = invoke(...args);
    assert.equal(enabled.status, 0);
    assert.deepEqual(JSON.parse(enabled.stdout), { port: 5000 });
    assert.match(enabled.stderr, /selected port/);
    const quiet = invoke(...args, '--debug=false');
    assert.equal(quiet.stderr, '');
    assert.equal(quiet.stdout, enabled.stdout);
  });
  it('should fail before running the handler on invalid input', () => {
    const invalid = invoke('--json');
    assert.equal(invalid.status, 1);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, /--port/);
    assert.doesNotMatch(invalid.stderr, /selected port/);
  });
});
