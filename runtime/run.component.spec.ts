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
    assert.deepEqual(JSON.parse(invalid.stdout), {
      ok: false,
      status: 'error',
      error: 'invalid number for --port',
      exitCode: 1,
    });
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

  it('should return the same check result with a failing status in text and JSON', async () => {
    const command = defineCommand({
      description: 'check the cache',
      options: {},
      json: true,
      run({ setExitCode }) {
        setExitCode(3);
        return { ok: false, changed: 2 };
      },
      format: (result) => result.changed + ' files changed',
    });
    for (const json of [false, true]) {
      const io = capture({ argv: json ? ['--json'] : [] });
      assert.equal(await run({ name: 'check', command }, io.runtime), 3);
      assert.equal(io.out(), json ? '{"ok":false,"changed":2}\n' : '2 files changed\n');
      assert.equal(io.err(), '');
    }
  });

  it('should explain a warning and failure while keeping private error fields out of JSON', async () => {
    const problem = {
      message: 'cannot read settings',
      reason: 'file is missing',
      impact: 'profile unavailable',
      steps: ['select another file', 'retry'],
      link: 'https://example.org/settings',
      token: 'private',
    };
    const command = defineCommand({
      description: 'preview',
      options: {},
      json: true,
      run({ warn, fail }) {
        warn({ message: 'using local defaults', reason: 'no team profile' });
        return fail(problem, 2);
      },
    });
    const io = capture({ argv: ['--json'], env: { FORCE_COLOR: '1' } });
    assert.equal(await run({ name: 'test', command }, io.runtime), 2);
    assert.deepEqual(JSON.parse(io.out()), {
      ok: false,
      status: 'error',
      exitCode: 2,
      error: problem.message,
      reason: problem.reason,
      impact: problem.impact,
      steps: problem.steps,
      link: problem.link,
    });
    assert.match(io.err(), /using local defaults\n {2}reason: no team profile/);
    assert.match(
      io.err(),
      /next steps:\n {4}1. select another file\n {4}2. retry\n {2}help: https:/,
    );
    assert.doesNotMatch(io.err() + io.out(), /private/);
  });

  it('should map thrown errors and never write a second JSON value on a failed sink', async () => {
    const command = defineCommand({
      description: 'test',
      options: {},
      json: true,
      run() {
        throw Error('private');
      },
    });
    const io = capture({
      argv: ['--json'],
      onError: () => ({ message: 'unavailable', reason: 'offline', code: 5 }),
    });
    assert.equal(await run({ name: 'tool', command }, io.runtime), 5);
    assert.equal(JSON.parse(io.out()).reason, 'offline');
    assert.doesNotMatch(io.out() + io.err(), /private/);
    let writes = 0;
    const closed = capture({
      argv: ['--json'],
      stdout() {
        writes++;
        throw Error('closed');
      },
    });
    assert.equal(await run(port, closed.runtime), 1);
    assert.equal(writes, 1);
  });

  it('should stream exact chunks and JSON lines in order through the runtime writers', async () => {
    const events: string[] = [];
    const io = capture({
      async stdout(text) {
        await Promise.resolve();
        events.push(text);
      },
      drain() {
        events.push('done');
      },
    });
    const command = defineCommand({
      description: 'watch',
      options: {},
      async run({ writeJsonLine, setExitCode }) {
        await writeJsonLine({ name: 'a\nb' });
        assert.equal(events.length, 1);
        await writeJsonLine(false);
        setExitCode(7);
      },
    });
    assert.equal(await run({ name: 'tool', command }, io.runtime), 7);
    assert.deepEqual(events, [JSON.stringify({ name: 'a\nb' }) + '\n', 'false\n', 'done']);
    const raw = capture();
    const text = defineCommand({
      description: 'show',
      options: {},
      async run({ write }) {
        await write('one ');
        await write('two');
      },
    });
    assert.equal(await run({ name: 'tool', command: text }, raw.runtime), 0);
    assert.equal(raw.out(), 'one two');
  });

  it('should reject mixed streams and protect the single JSON result', async () => {
    const command = defineCommand({
      description: 'watch',
      options: {},
      json: true,
      async run({ writeJsonLine, write }) {
        await writeJsonLine(1);
        await write('extra');
      },
    });
    const io = capture();
    assert.equal(await run({ name: 'tool', command }, io.runtime), 1);
    assert.equal(io.out(), '1\n');
    assert.match(io.err(), /cannot mix/);
    const json = capture({ argv: ['--json'] });
    assert.equal(await run({ name: 'tool', command }, json.runtime), 1);
    assert.equal(JSON.parse(json.out()).ok, false);
  });

  it('should separate optional child arguments from the wrapper in execution and help', async () => {
    const command = defineCommand({
      description: 'preview the child arguments',
      forward: true,
      options: {},
      run: ({ forwarded }) => JSON.stringify(forwarded),
    });
    const cli = { name: 'preview', command };
    for (const argv of [[], ['--'], ['--', '--version', '']]) {
      const io = capture({ argv });
      assert.equal(await run(cli, io.runtime), 0);
      assert.deepEqual(JSON.parse(io.out()), argv.slice(1));
    }
    assert.match(renderHelp(cli), /preview \[options\] \[-- <arg>\.\.\.\]/);
    for (const page of [renderHelp(cli, 'full'), renderMarkdown(cli)]) {
      assert.match(page, /\[--version\]\n +\[-- <arg>\.\.\.\]/);
    }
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
