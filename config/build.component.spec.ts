import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, type Options } from '../index.js';
import {
  buildCli,
  source,
  type BuiltCli,
  type CommandProvider,
  type ConfigContext,
} from '../config.js';

async function invoke(cli: BuiltCli<unknown>, argv: string[], env: Record<string, string> = {}) {
  let out = '',
    err = '',
    drained = false;
  const status = await run(cli, {
    argv,
    env,
    stdout(s) {
      out += s;
    },
    stderr(s) {
      err += s;
    },
    drain() {
      drained = true;
    },
  });
  assert.ok(drained);
  return { status, out, err };
}

const status = {
  description: 'show settings',
  options: {},
  async run({ config }: ConfigContext<Options>) {
    return JSON.stringify(await config.app());
  },
};
const defaults = {
  name: 'tool',
  commands: { status },
  app: { profile: 'local', dataRoot: 'data' },
};

describe('configured CLI', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'clikit-config-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  function file(name: string, text: string) {
    const path = join(dir, name);
    writeFileSync(path, text);
    return path;
  }
  it('should apply explicit globals, caller, file, environment, user, managed and default fields in order', async () => {
    const explicit = file('custom.yaml', 'app:\n  profile: explicit\n');
    const env = { TOOL_CONFIG_DIR: dir, TOOL_PROFILE: 'environment' };
    const cli = buildCli([
      source.flags({ profile: 'app.profile' }),
      { app: { limit: 0 } },
      source.explicit(),
      source.env({ PROFILE: 'app.profile' }),
      source.user(),
      source.managed(),
      { ...defaults, app: { ...defaults.app, limit: 12 } },
    ]);
    const read = async (
      argv: string[] = [],
      vars: Record<string, string> = { TOOL_CONFIG_DIR: dir },
    ) => {
      const { config } = await cli.prepare({ argv, env: vars });
      const app = await config.app();
      assert.equal(app.limit, 0);
      return app.profile;
    };
    assert.equal(await read(), 'local');
    file('config.json', '{"app":{"profile":"managed","limit":1}}');
    assert.equal(await read(), 'managed');
    file('config.yaml', 'app:\n  profile: user\n');
    assert.equal(await read(), 'user');
    assert.equal(await read([], env), 'environment');
    assert.equal(await read(['--config=' + explicit], env), 'explicit');
    assert.equal(await read(['--config', explicit, '--profile', 'flag'], env), 'flag');
    const result = await invoke(cli, ['status', '--profile=flag'], env);
    assert.equal(JSON.parse(result.out).profile, 'flag');
    assert.equal((await cli.prepare({ env })).config.origin('app.profile'), 'env');
    assert.equal((await cli.prepare({ env })).config.origin('app.limit'), 'source 2');
  });
  it('should resolve file-relative fields, retain arbitrary keys and respect false, empty lists and keyed records', async () => {
    const path = file(
      'config.yaml',
      `cache: false
theme:
  warning: red
command-sources: []
app:
  data-root: ./files
  labels:
    team-id: 42
  servers:
    - id: demo
      tags: []
`,
    );
    const servers = [{ id: 'demo', tags: ['a', 'b'], port: 42 }];
    const cli = buildCli([
      source.file(path),
      {
        ...defaults,
        cache: true,
        commandSources: ['cloud'],
        theme: { primary: 'green' },
        paths: ['app.dataRoot'],
        keyedArrays: ['app.servers'],
        app: { ...defaults.app, servers },
      },
    ]);
    const { config } = await cli.prepare();
    assert.deepEqual(config.cli.theme, { primary: 'green', warning: 'red' });
    assert.equal(config.cli.cache, false);
    assert.deepEqual(config.cli.commandSources, []);
    assert.equal(config.origin('theme.warning'), path);
    assert.deepEqual(await config.app(), {
      profile: 'local',
      dataRoot: join(dir, 'files'),
      labels: { 'team-id': 42 },
      servers: [{ id: 'demo', port: 42, tags: [] }],
    });
    assert.deepEqual(servers[0]?.tags, ['a', 'b']);
    assert.ok(!Object.isFrozen(servers));
  });
  it('should read once and defer the product parser until first use in each invocation', async () => {
    let count = 0;
    const path = file('data.json', '{"app":{"profile":"first"}}');
    const cli = buildCli([
      source.file(path),
      {
        ...defaults,
        parseApp: async (data) => {
          count++;
          return { profile: String(data.profile) };
        },
      },
    ]);
    assert.equal((await invoke(cli, ['--help'])).status, 0);
    const { config } = await cli.prepare();
    assert.equal(count, 0);
    file('data.json', '{"app":{"profile":"second"}}');
    assert.equal(config.app(), config.app());
    assert.equal((await config.app()).profile, 'first');
    assert.equal(count, 1);
    assert.equal(JSON.parse((await invoke(cli, ['status'])).out).profile, 'second');
    assert.equal(count, 2);
  });
  it('should report bad or missing inputs through the runner and reject ambiguous and executable file fields', async () => {
    const bad = file('bad.yaml', 'app: {dataRoot: a, data-root: b}');
    const cli = buildCli([source.explicit(), defaults]);
    for (const [fileName, pattern] of [
      [bad, /ambiguous/],
      [join(dir, 'missing.yaml'), /missing.yaml/],
      [file('bad.json', '{'), /bad.json/],
      [file('code.yaml', 'commands: {}'), /unknown setting/],
      [file('unsafe.json', '{"app":{"__proto__":{}}}'), /invalid setting/],
    ] as const) {
      const result = await invoke(cli, ['--config', fileName, 'status']);
      assert.equal(result.status, 1);
      assert.equal(result.out, '');
      assert.match(result.err, pattern);
    }
  });
  it('should leave positionals after the separator alone and allow injected commands', async () => {
    const cli = buildCli([
      source.flags(),
      source.explicit(),
      {
        commands: {
          echo: {
            description: 'echo',
            options: { name: { type: 'string', positional: 'only', description: 'name' } },
            run: ({ options }) => String(options.name),
          },
        },
      },
      defaults,
    ]);
    assert.equal((await invoke(cli, ['echo', '--', '--config'])).out, '--config\n');
    await assert.rejects(
      buildCli([{ commands: { status } }, defaults]).prepare(),
      /status in defaults and source 1/,
    );
  });

  it('should document only enabled settings in full help and reject removed cache controls', async () => {
    const cli = buildCli([source.flags({ profile: 'app.profile' }), source.explicit(), defaults]);
    const quick = await invoke(cli, ['-h']);
    assert.doesNotMatch(quick.out, /--profile|--no-cache|--config/);
    const full = await invoke(cli, ['status', '--help']);
    assert.match(full.out, /--profile <value>/);
    assert.match(full.out, /--no-cache/);
    assert.match(full.out, /--config <file>/);
    for (const flag of ['--cache-root', '--refresh-cache', '--cache']) {
      assert.ok(!full.out.includes(flag));
      assert.equal((await invoke(cli, [flag, 'status'])).status, 1);
    }
    assert.doesNotMatch((await invoke(buildCli([defaults]), ['--help'])).out, /CONFIGURATION/);
  });

  it('should preserve forwarded arguments across configuration, aliases and lazy dispatch', async () => {
    let loaded = 0;
    const cli = buildCli([
      source.flags(),
      source.explicit(),
      {
        name: 'devtool',
        commands: {
          exec: {
            description: 'run a child',
            aliases: ['x'],
            forward: 'required',
            options: {
              service: {
                type: 'string',
                description: 'target',
                metavar: 'service',
                positional: 'only',
                required: true,
              },
            },
            load() {
              loaded++;
              return ({ options, forwarded }) => JSON.stringify([options.service, forwarded]);
            },
          },
        },
      },
    ]);
    for (const argv of [
      ['exec', 'web'],
      ['exec', 'web', '--'],
      ['exec', 'web', 'extra', '--', 'cmd'],
    ])
      assert.equal((await invoke(cli, argv)).status, 1);
    const help = await invoke(cli, ['exec', '-h']);
    assert.match(help.out, /devtool exec <service> \[options\] -- <arg>\.\.\./);
    assert.equal(loaded, 0);
    const args = [
      'echo',
      'two words',
      '',
      '--debug',
      '--config',
      '--no-cache',
      '--json',
      '--help',
      '--',
    ];
    const result = await invoke(cli, ['x', 'web', '--', ...args]);
    assert.deepEqual(JSON.parse(result.out), ['web', args]);
    assert.equal(loaded, 1);
  });

  function fixture() {
    const calls: string[] = [];
    let id = 'cloud';
    const provider: CommandProvider = {
      revision: () => id,
      discover() {
        calls.push('discover ' + id);
        return { [id]: { description: 'remote', aliases: ['remote'], options: {} } };
      },
      load(path) {
        calls.push('load ' + path.join(' '));
        if (path[0] !== id) throw new Error('removed handler');
        return () => path.join(' ');
      },
    };
    const base = {
      ...defaults,
      cacheRoot: dir,
      providers: { extra: provider },
      commandSources: ['extra'],
    };
    const cli = buildCli([source.flags(), source.env({ PROFILE: 'app.profile' }), base]);
    return {
      cli,
      calls,
      base,
      change(name: string) {
        id = name;
      },
      cache: () => join(dir, readdirSync(dir)[0]!),
    };
  }
  it('should skip discovery and imports on warm help, load canonical routes and keep environment out of the cache', async () => {
    const { cli, calls, cache } = fixture();
    assert.equal((await invoke(cli, ['--help'], { TOOL_PROFILE: 'secret-value' })).status, 0);
    assert.deepEqual(calls, ['discover cloud']);
    const contents = readFileSync(cache(), 'utf8');
    assert.doesNotMatch(contents, /secret-value|load|run|dataRoot/);
    assert.equal((await invoke(cli, ['cloud', '--help'])).status, 0);
    assert.equal((await invoke(cli, ['cloud', '--bogus'])).status, 1);
    assert.equal((await invoke(cli, ['remote'])).out, 'cloud\n');
    assert.deepEqual(calls, ['discover cloud', 'load cloud']);
    assert.equal(
      JSON.parse((await invoke(cli, ['status'], { TOOL_PROFILE: 'new' })).out).profile,
      'new',
    );
    assert.equal(readFileSync(cache(), 'utf8'), contents);
  });
  it('should discover changes after an unknown route and reject removed handlers immediately', async () => {
    const { cli, change } = fixture();
    await invoke(cli, ['status']);
    change('sync');
    assert.match((await invoke(cli, ['sync'])).err, /unknown command/);
    assert.equal((await invoke(cli, ['sync'])).out, 'sync\n');
    change('fresh');
    assert.match((await invoke(cli, ['sync'])).err, /removed handler/);
    assert.equal((await invoke(cli, ['fresh'])).out, 'fresh\n');
  });
  it('should bypass without replacing the cache, recover corrupt data and honor provider selection', async () => {
    const { cli, base, change, cache } = fixture();
    await invoke(cli, ['status', '--no-cache']);
    assert.deepEqual(readdirSync(dir), []);
    await invoke(cli, ['status']);
    change('other');
    const before = readFileSync(cache(), 'utf8');
    assert.equal((await invoke(cli, ['--no-cache', 'other'])).out, 'other\n');
    assert.equal(readFileSync(cache(), 'utf8'), before);
    writeFileSync(cache(), '{');
    assert.equal((await invoke(cli, ['other'])).out, 'other\n');
    assert.match(
      (await invoke(buildCli([{ commandSources: [] }, base]), ['other'])).err,
      /unknown command/,
    );
    await assert.rejects(
      buildCli([{ commandSources: ['invalid'] }, base]).prepare(),
      /unknown command provider/,
    );
  });
  it('should preserve the last good cache, stdout and exit status when refresh collides', async () => {
    const { cli, cache, change } = fixture();
    const before = await invoke(cli, ['status']);
    const contents = readFileSync(cache(), 'utf8');
    change('status');
    const after = await invoke(cli, ['status']);
    assert.equal(after.status, 0);
    assert.equal(after.out, before.out);
    assert.match(after.err, /warning: command cache refresh failed: duplicate command: status/);
    assert.equal(readFileSync(cache(), 'utf8'), contents);
    assert.equal((await invoke(cli, ['missing'])).status, 1);
  });
  it('should discover commands from an initially empty unversioned provider after output', async () => {
    const { base } = fixture();
    const events: string[] = [];
    const provider = base.providers.extra;
    delete provider.revision;
    provider.discover = (): ReturnType<CommandProvider['discover']> => {
      events.push('discover');
      return events.length === 1 ? {} : { sync: { description: 'synchronize', options: {} } };
    };
    const cli = buildCli([base]);
    assert.equal(
      await run(cli, {
        argv: ['status'],
        stdout() {
          events.push('print');
        },
      }),
      0,
    );
    assert.deepEqual(events, ['discover', 'print', 'discover']);
    assert.match((await invoke(cli, ['sync', '--help'])).out, /tool sync/);
  });
  it('should redact parser excerpts and preserve an explicit nonzero status on a failed write', async () => {
    const invalid = file('invalid.yaml', 'app: [private-value');
    const error = await invoke(buildCli([source.file(invalid), defaults]), ['status']);
    assert.match(error.err, /invalid YAML/);
    assert.doesNotMatch(error.err, /private-value/);
    const { base } = fixture();
    const cli = buildCli([
      {
        cacheRoot: invalid,
        commands: {
          stop: {
            description: 'stop',
            options: {},
            run(ctx) {
              ctx.fail('halt', 7);
            },
          },
        },
      },
      base,
    ]);
    const result = await invoke(cli, ['stop']);
    assert.equal(result.status, 7);
    assert.match(result.err, /warning: command cache refresh failed/);
  });
  it('should prevent a slow writer replacing a newer catalog', async () => {
    const { cli, change } = fixture();
    const stale = await cli.prepare();
    const newer = await cli.prepare();
    change('later');
    await newer.finish();
    change('old');
    await stale.finish();
    assert.ok((await cli.prepare()).cli.commands.later);
  });
});
