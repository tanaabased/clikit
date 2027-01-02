import assert from 'node:assert/strict';
import { createManifest, renderMarkdown } from '../docs.js';
import {
  defineCommand,
  renderHelp,
  renderUsage,
  run,
  type MultiCli,
  type CachedCli,
  type Context,
  type Options,
} from '../index.js';

function fixture() {
  const loaded: string[] = [];
  const inputs = {
    file: { type: 'string', positional: 'only', metavar: 'file', description: 'input' },
    dest: { type: 'string', required: true, env: true, description: 'choose a target' },
  } as const;
  const copy = defineCommand({
    description: 'copy one file',
    aliases: ['cp'],
    options: inputs,
    notes: ['check **both** paths before using `--dest`.'],
    async load() {
      loaded.push('copy');
      return {
        run({ path, options, globals, debug }: Context<typeof inputs>) {
          const dest: string = options.dest;
          debug('selected ' + dest);
          return { path, options, globals };
        },
        format: ({ options }) => options.dest,
      };
    },
  });
  const cli = {
    name: 'my-app',
    version: '1.2.3',
    json: true,
    globals: {
      profile: {
        type: 'string',
        env: true,
        short: 'p',
        default: 'local',
        description: 'select profile',
      },
    },
    commands: {
      files: { description: 'manage files', aliases: ['fs'], commands: { copy } },
      broken: defineCommand({
        description: 'fail on import',
        options: {},
        async load() {
          loaded.push('broken');
          throw Error('failed import');
        },
      }),
      ping: defineCommand({
        description: 'check',
        options: {},
        run() {
          return 'pong';
        },
      }),
    },
  } satisfies MultiCli;
  return { cli, loaded };
}
async function invoke(cli: MultiCli | CachedCli, argv: string[], env: Record<string, string> = {}) {
  let out = '',
    err = '',
    drains = 0;
  const code = await run(cli, {
    argv,
    env,
    stdout: (s) => {
      out += s;
    },
    stderr: (s) => {
      err += s;
    },
    drain: () => {
      drains++;
    },
  });
  assert.equal(drains, 1);
  return { out, err, code };
}

describe('command routing', () => {
  it('should resolve local help and aliases before loading any handler', async () => {
    const { cli, loaded } = fixture();
    for (const path of [[], ['files'], ['files', 'copy']]) {
      const quick = renderHelp(cli, 'quick', { path });
      if (path.length < 2) assert.equal((await invoke(cli, path)).out, quick + '\n');
      assert.equal((await invoke(cli, [...path, '-h'])).out, quick + '\n');
      assert.equal(
        (await invoke(cli, [...path, '--help'])).out,
        renderHelp(cli, 'full', { path }) + '\n',
      );
      assert(quick.startsWith(renderUsage(cli, 'quick', { path })));
    }
    assert.match(renderHelp(cli), /files \(fs\)/);
    assert.doesNotMatch(renderHelp(cli, 'full'), /--dest|copy one/);
    assert.match(renderMarkdown(cli, ['fs']), /`copy` \(`cp`\)/);
    assert.match(renderMarkdown(cli, ['fs', 'cp']), /check \*\*both\*\*/);
    assert.match(renderHelp(cli, 'full', { path: ['fs', 'cp'] }), /MY_APP_DEST/);
    assert.equal(
      (await invoke(cli, ['files', 'copy', '-V'], { MY_APP_JSON: 'invalid' })).out,
      'v1.2.3\n',
    );
    assert.equal((await invoke(cli, ['files', 'copy', '-h'], { MY_APP_JSON: 'invalid' })).code, 0);
    assert.deepEqual(loaded, []);
  });
  it('should reject invalid paths and inputs at the affected scope without importing a handler', async () => {
    const { cli, loaded } = fixture();
    for (const [argv, scope] of [
      ['unknown', 'my-app'],
      ['constructor', 'my-app'],
      ['files bogus', 'my-app files'],
      ['files --dest tmp copy', 'my-app files'],
      ['fs cp', 'my-app files copy'],
      ['fs cp a b --dest d', 'my-app files copy'],
      ['fs cp --file a --dest b', 'my-app files copy'],
    ] as const) {
      const result = await invoke(cli, argv.split(' '));
      assert.equal(result.code, 1, argv);
      assert.equal(result.out, '');
      assert(result.err.endsWith('try ' + scope + ' -h\n'), result.err);
    }
    assert.deepEqual(loaded, []);
  });
  it('should report early failures in the requested format without reading child flags', async () => {
    const { cli, loaded } = fixture();
    for (const argv of [
      ['--json', 'files', 'missing'],
      ['missing', '--json=on'],
      ['fs', 'cp', '--json'],
      ['fs', 'cp', '--bad', '--json'],
      ['--json', 'fs', 'cp', '--dest', '--', '--no-json'],
    ]) {
      const result = await invoke(cli, argv);
      assert.equal(result.code, 1);
      const failure = JSON.parse(result.out);
      assert.deepEqual(failure, {
        ok: false,
        status: 'error',
        error: result.err.split('\n')[0]!.slice('error: '.length),
        exitCode: 1,
      });
      assert.match(result.err, /try my-app/);
    }
    const env = { MY_APP_JSON: '1' };
    assert.equal(JSON.parse((await invoke(cli, ['missing'], env)).out).ok, false);
    assert.equal((await invoke(cli, ['--json', 'missing', '--json=false'], env)).out, '');
    assert.equal((await invoke(cli, ['missing', '--', '--json'])).out, '');
    assert.equal((await invoke({ ...cli, json: false }, ['--json', 'missing'], env)).out, '');
    assert.deepEqual(loaded, []);
  });
  it('should accept only declared switches around routes', async () => {
    const { cli, loaded } = fixture();
    const tool = {
      ...cli,
      globals: {
        ...cli.globals,
        force: { type: 'boolean', description: 'force', default: false } as const,
      },
    };
    for (const flag of ['--no-json', '--no-force']) {
      for (const args of [
        [flag, 'fs', 'cp'],
        ['fs', 'cp', flag],
      ]) {
        assert.match((await invoke(tool, [...args, '--dest=out'])).err, /unknown option/);
      }
    }
    assert.deepEqual(loaded, []);
    for (const value of [true, false]) {
      const flag = '--force=' + value;
      for (const args of [
        [flag, 'fs', 'cp'],
        ['fs', 'cp', flag],
      ]) {
        const result = await invoke(tool, [...args, '--dest=out', '--json=true']);
        assert.equal(JSON.parse(result.out).globals.force, value);
      }
    }
    for (const help of [renderHelp(cli, 'quick'), renderHelp(cli, 'full'), renderMarkdown(cli)]) {
      assert.match(help, /--json=false/);
      assert.doesNotMatch(help, /--no-json/);
    }
  });
  it('should scope diagnostics and parse globals on either side of nested routes', async () => {
    const { cli, loaded } = fixture();
    for (const argv of [
      ['--profile', 'files', 'fs', 'cp'],
      ['files', '-p', 'files', 'cp'],
      ['fs', 'copy', '--profile=files'],
    ]) {
      const result = await invoke(cli, [...argv, '--dest', 'out', '--', '-h'], {
        MY_APP_PROFILE: 'env',
        MY_APP_DEBUG: 'my-app:files:*',
        MY_APP_JSON: '1',
        MY_APP_DEST: 'env',
      });
      assert.equal(result.code, 0, result.err);
      assert.deepEqual(JSON.parse(result.out), {
        path: ['files', 'copy'],
        options: { file: '-h', dest: 'out' },
        globals: { profile: 'files' },
      });
      assert.equal(result.err, 'debug my-app:files:copy: selected out\n');
    }
    assert.equal(
      (
        await invoke(cli, ['--json=false', 'fs', 'cp'], {
          MY_APP_DEST: 'inherited',
          MY_APP_JSON: '1',
        })
      ).out,
      'inherited\n',
    );
    assert.deepEqual(loaded, ['copy', 'copy', 'copy', 'copy']);
    assert.equal((await invoke(cli, ['ping'])).out, 'pong\n');
  });
  it('should accept a direct function, a deferred function and an async cached function', async () => {
    const hello = ({ path }: Context<Options>) => 'hello ' + path.join(' ');
    const metadata = { description: 'greet', options: {} };
    const cli = {
      name: 'tool',
      commands: {
        direct: defineCommand({ ...metadata, run: hello }),
        deferred: defineCommand({ ...metadata, load: () => hello }),
      },
    };
    for (const name of ['direct', 'deferred']) {
      assert.equal((await invoke(cli, [name])).out, 'hello ' + name + '\n');
    }
    const cached: CachedCli = { ...createManifest(cli), load: async () => hello };
    assert.equal((await invoke(cached, ['deferred'])).out, 'hello deferred\n');
  });
  it('should retain diagnostics and drain when the selected module fails to load', async () => {
    const { cli, loaded } = fixture();
    assert.deepEqual(await invoke(cli, ['broken']), {
      err: 'error: failed import\n',
      out: '',
      code: 1,
    });
    assert.deepEqual(loaded, ['broken']);
  });
  it('should use a JSON round trip for all help and load only a valid canonical path', async () => {
    const { cli, loaded } = fixture();
    const cached: CachedCli = {
      ...JSON.parse(JSON.stringify(createManifest(cli))),
      async load(path: readonly string[]) {
        loaded.push(path.join('/'));
        return { run: ({ options }: Context<Options>) => String(options.dest) };
      },
    };
    for (const path of [[], ['fs'], ['fs', 'cp']]) {
      assert.equal(renderMarkdown(cached, path), renderMarkdown(cli, path));
      assert.equal(
        (await invoke(cached, [...path, '-h'])).out,
        renderHelp(cli, 'quick', { path }) + '\n',
      );
    }
    assert.equal((await invoke(cached, ['fs', 'cp'])).code, 1);
    assert.deepEqual(loaded, []);
    assert.equal((await invoke(cached, ['fs', 'cp', '--dest', 'from-cache'])).out, 'from-cache\n');
    assert.deepEqual(loaded, ['files/copy']);
    assert.match(
      (await invoke({ ...cached, schema: 2 as 1 }, ['ping'])).err,
      /unsupported command manifest/,
    );
  });
  it('should compile contributed metadata without linking to executable code', async () => {
    const commands = { inspect: { description: 'inspect a file', options: {}, aliases: ['show'] } };
    const metadata = { name: 'external', json: true, commands };
    const manifest = createManifest(metadata);
    assert.equal(renderMarkdown(manifest, ['show']), renderMarkdown(metadata, ['inspect']));
    const cached: CachedCli = {
      ...manifest,
      async load(path) {
        return { run: () => path };
      },
    };
    const info = await invoke(cached, ['--json', 'show', '--help'], { FORCE_COLOR: '1' });
    assert.deepEqual(JSON.parse(info.out), {
      help: renderHelp(metadata, 'full', { path: ['inspect'] }),
    });
    assert.deepEqual(JSON.parse((await invoke(cached, ['show', '--json'])).out), ['inspect']);
  });
  it('should reject conflicting names, aliases and global flags at compile time', () => {
    const { cli } = fixture();
    assert.throws(
      () => createManifest({ ...cli, commands: { ...cli.commands, fs: cli.commands.ping } }),
      /duplicate command/,
    );
    assert.throws(
      () => createManifest({ ...cli, globals: { dest: cli.globals.profile } }),
      /duplicate option/,
    );
    assert.throws(() => createManifest({ ...cli, commands: {} }), /at least one/);
    assert.throws(() => renderMarkdown(cli, ['ping', 'extra']), /unexpected command path/);
  });
});
