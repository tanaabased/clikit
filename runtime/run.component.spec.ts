import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { renderMarkdown } from '../docs.js';
import { cli as merge } from '../examples/merge/cli.js';
import { port } from '../examples/port-command.js';
import { renderHelp, run, defineCommand, literal, type Runtime } from '../index.js';
import { parse } from '../input/parse.js';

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

describe('run', () => {
  it('should propagate a changed default to parsing, both views and the manual', () => {
    const changed = {
      ...port,
      command: {
        ...port.command,
        options: { port: { ...port.command.options.port, default: 9876 } },
      },
    };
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

  it('should use the CLI name alone even when the command has a different identity', async () => {
    const cli = { name: 'join-files', command: merge.command };
    const full = renderHelp(cli, 'full');
    assert.match(full, /join-files <file> <file>\.\.\. \[options\]/);
    assert.match(full, /join-files --input <file> --input <file>/);
    assert.match(full, /JOIN_FILES_ARRAYS/);
    assert.doesNotMatch(full, /join-files merge /);
    assert.match(renderMarkdown(cli), /JOIN_FILES_INPUT/);
    const io = capture({ env: { DEBUG: 'join-*' }, argv: ['a', 'b'] });
    await run(
      {
        ...cli,
        command: {
          ...cli.command,
          run({ debug }) {
            debug('called');
            return 'ok';
          },
        },
      },
      io.runtime,
    );
    assert.match(io.err(), /debug join-files: called/);
  });
  it('should keep literal overrides separate from usage and structured help', () => {
    const cli = {
      ...merge,
      command: {
        ...merge.command,
        usage: { quick: literal('merge **paths**') },
        fullHelp: literal('🛠  **keep**'),
      },
    };
    assert.match(renderHelp(cli), /merge \*\*paths\*\*/);
    assert.equal(renderHelp(cli, 'full'), '🛠  **keep**');
    assert.equal(renderMarkdown(cli), '```text\n🛠  **keep**\n```\n');
    const md = { ...cli, command: { ...cli.command, fullHelp: '## Usage\n\n**hello**' } };
    assert.equal(renderHelp(md, 'full'), 'USAGE:\n\nhello');
    assert.equal(renderMarkdown(md), '## Usage\n\n**hello**\n');
  });
  it('should drain asynchronous writes in order and preserve the original failure', async () => {
    const io = capture({
      argv: ['--debug'],
      drain() {
        throw Error('cleanup');
      },
    });
    const cli = {
      name: 'sample',
      command: defineCommand({
        description: 'sample',
        options: {},
        run({ debug, warn, error, fail }) {
          debug('start');
          warn('recoverable');
          error('continued');
          fail('done', 7);
        },
      }),
    };
    assert.equal(await run(cli, io.runtime), 7);
    assert.equal(io.out(), '');
    assert.equal(
      io.err(),
      'debug sample: start\nwarning: recoverable\nerror: continued\nerror: done\n',
    );
  });
  it('should report rejected handlers once and support custom error handling', async () => {
    const cli = {
      name: 'sample',
      command: defineCommand({
        description: 'test',
        options: {},
        async run() {
          throw Error('original');
        },
      }),
    };
    const custom = capture({ onError: () => ({ message: 'mapped', code: 4 }) });
    assert.equal(await run(cli, custom.runtime), 4);
    assert.equal(custom.err(), 'error: mapped\n');
    const broken = capture({
      onError() {
        throw Error('secondary');
      },
    });
    assert.equal(await run(cli, broken.runtime), 1);
    assert.equal(broken.err(), 'error: original\n');
  });
  it('should resolve auto for unattended runs and preserve explicit input', async () => {
    const cli = {
      name: 'ask',
      command: defineCommand({
        description: 'ask',
        auto: true,
        options: { name: { type: 'string', default: 'a', env: true, description: 'name' } },
        run({ auto, supplied }) {
          return [auto, supplied.has('name')].join(',');
        },
      }),
    };
    for (const [runtime, expected] of [
      [{ interactive: true }, 'false,false'],
      [{ interactive: true, env: { ASK_AUTO: 'on' } }, 'true,false'],
      [{ interactive: true, env: { ASK_AUTO: 'on' }, argv: ['--auto=false'] }, 'false,false'],
      [{ interactive: true, env: { CI: '1' } }, 'true,false'],
      [{ interactive: true, argv: ['--auto', '--name=b'] }, 'true,true'],
      [{ interactive: false, env: { ASK_NAME: 'b' } }, 'true,true'],
    ] as const) {
      const io = capture(runtime);
      assert.equal(await run(cli, io.runtime), 0);
      assert.equal(io.out().trim(), expected);
    }
  });
  it('should allow explicit debug scope and respect selectors, exclusions and opt-out', async () => {
    const command = defineCommand({
      description: 'trace',
      options: {},
      run({ debug }) {
        debug('test');
        return 'done';
      },
    });
    const cli = { name: 'join', command, debug: { namespace: 'company:join', env: 'TRACE' } };
    for (const [env, argv, expected] of [
      [{ DEBUG: 'company:*' }, [], true],
      [{ DEBUG: '*,-company:join' }, [], false],
      [{ DEBUG: 'other', RUNNER_DEBUG: '1' }, [], false],
      [{ TRACE: 'off', DEBUG: '*' }, [], false],
      [{ TRACE: '0' }, ['--debug=company:join'], true],
      [{ TRACE: '1' }, ['--debug=false'], false],
    ] as const) {
      const io = capture({ argv, env });
      assert.equal(await run(cli, io.runtime), 0);
      assert.equal(io.err(), expected ? 'debug company:join: test\n' : '');
    }
    const quiet = capture({ env: { DEBUG: '*' } });
    await run({ ...cli, debug: false }, quiet.runtime);
    assert.equal(quiet.err(), '');
    assert.doesNotMatch(renderHelp({ ...cli, debug: false }, 'full'), /--debug|RUNNER_DEBUG/);
  });
  it('should pass the output palette to format and bypass it for JSON', async () => {
    const command = defineCommand({
      description: 'preview',
      json: true,
      options: {},
      run: () => ({ target: './pkg' }),
      format({ target }, { style }) {
        return [
          style.bold('tool'),
          style.action('check'),
          style.target(target),
          style.dim('(preview)'),
        ].join(' ');
      },
    });
    const cli = { name: 'tool', command, theme: { secondary: '#123456' as const } };
    const color = capture({ env: { FORCE_COLOR: '1' } });
    assert.equal(await run(cli, color.runtime), 0);
    assert.equal(
      color.out(),
      '\x1b[1mtool\x1b[22m \x1b[38;2;0;200;138mcheck\x1b[39m \x1b[38;2;18;52;86m./pkg\x1b[39m \x1b[2m(preview)\x1b[22m\n',
    );
    const plain = capture({ env: { FORCE_COLOR: '1', NO_COLOR: '1' } });
    await run(cli, plain.runtime);
    assert.equal(plain.out(), 'tool check ./pkg (preview)\n');
    const json = capture({ argv: ['--json'], env: { FORCE_COLOR: '1' } });
    await run(cli, json.runtime);
    assert.equal(json.out(), '{"target":"./pkg"}\n');
  });
  it('should disable ANSI with NO_COLOR and preserve machine-readable output', async () => {
    const command = defineCommand({
      description: 'trace',
      json: true,
      options: {},
      run({ warn, style }) {
        warn('low disk space');
        return style.target('result');
      },
    });
    for (const disabled of [false, true]) {
      const io = capture({
        argv: ['--json'],
        env: { FORCE_COLOR: '1', NO_COLOR: disabled ? '1' : '' },
      });
      assert.equal(
        await run({ name: 'report', command, theme: { warning: '#abcdef' } }, io.runtime),
        0,
      );
      assert.equal(io.out(), '"result"\n');
      assert.equal(io.err().includes('\x1b[38;2;171;205;239m'), !disabled);
      if (disabled) assert.equal(io.err(), 'warning: low disk space\n');
    }
  });
  it('should finish queued writes before draining and report failed sinks', async () => {
    const events: string[] = [];
    const io = capture({
      argv: ['--debug'],
      async stderr() {
        await Promise.resolve();
        events.push('stderr');
      },
      stdout() {
        events.push('stdout');
      },
      drain() {
        events.push('drain');
      },
    });
    assert.equal(await run(port, io.runtime), 0);
    assert.deepEqual(events, ['stderr', 'stdout', 'drain']);
    const broken = capture({
      stdout() {
        throw Error('closed');
      },
    });
    assert.equal(await run(port, broken.runtime), 1);
    assert.equal(broken.err(), 'error: closed\n');
    const lost = capture({
      argv: ['--debug'],
      stderr() {
        throw Error('gone');
      },
    });
    assert.equal(await run(port, lost.runtime), 1);
  });
  it('should return usage on missing files and keep the root name in the hint', async () => {
    const io = capture();
    assert.equal(await run(merge, io.runtime), 1);
    assert.equal(io.out(), '');
    assert.equal(
      io.err(),
      'error: expected at least 2 <file> arguments\n\nUSAGE:\n  merge [options] <file> <file>...\n\ntry merge -h\n',
    );
  });
});

function capture(overrides: Runtime = {}) {
  let out = '',
    err = '';
  const runtime: Runtime = {
    argv: [],
    env: {},
    stdout(text) {
      out += text;
    },
    async stderr(text) {
      await Promise.resolve();
      err += text;
    },
    ...overrides,
  };
  return { runtime, out: () => out, err: () => err };
}
