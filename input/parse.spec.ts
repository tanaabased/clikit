import assert from 'node:assert/strict';

import { port } from '../examples/port-command.js';
import { cli as merge } from '../examples/merge/cli.js';
import { parse } from './parse.js';

describe('parse', () => {
  it('should resolve explicit switches independently and preserve noninteractive mode', () => {
    const flag = { type: 'boolean', default: false, description: 'switch' } as const;
    const cli = {
      name: 'tool',
      command: {
        description: 'tool',
        json: true,
        auto: true,
        options: { force: flag, 'no-color': flag },
        run() {
          return '';
        },
      },
    };
    for (const value of [true, false]) {
      const input = parse(
        cli,
        ['--force=' + value, '--no-color', '--json=false', '--auto=' + value],
        { TOOL_JSON: '1' },
      );
      assert(input.action === 'run');
      assert.equal(input.options.force, value);
      assert.equal(input.options['no-color'], true);
      assert.equal(input.json, false);
      assert.equal(input.auto, value);
    }
    for (const env of [{ CI: '1' }, { NONINTERACTIVE: '1' }, { TOOL_JSON: '1' }]) {
      const input = parse(cli, ['--auto=false'], env);
      assert(input.action === 'run' && input.auto);
    }
    for (const arg of ['--no-force', '--no-no-color'])
      assert.throws(() => parse(cli, [arg], {}), /unknown option/);
  });
  it('should prefer a flag over an invalid environment value and the environment over the default', () => {
    for (const [args, env, expected] of [
      [['--port', '3000'], 'no', 3000],
      [[], '4000', 4000],
      [[], undefined, 8080],
    ] as const) {
      const input = parse(port, [...args], { PORT: env });
      assert(input.action === 'run');
      assert.equal(input.options.port, expected);
    }
  });
  it('should reject empty, invalid and out-of-range ports', () => {
    for (const value of ['', 'abc', '0', '65536', 'Infinity']) {
      assert.throws(() => parse(port, ['--port=' + value], {}), /--port/);
    }
  });
  it('should preserve false, zero and repeated values over inherited defaults', () => {
    const input = parse(
      {
        name: 'count',
        command: {
          description: 'count',
          run() {
            return '';
          },
          options: {
            force: { type: 'boolean', default: true, env: 'FORCE', description: 'force' },
            count: { type: 'number', default: 20, description: 'count' },
            item: { type: 'list', default: [], env: 'ITEM', description: 'item' },
          },
        },
      },
      ['--force=false', '--count=0', '--item', 'a b', '--item', ''],
      { FORCE: 'on', ITEM: 'c,d' },
    );
    assert(input.action === 'run');
    assert.deepEqual(input.options, { force: false, count: 0, item: ['a b', ''] });
  });
  it('should reject unknown flags, positionals and disabled capabilities', () => {
    const command = { ...port, debug: false as const, command: { ...port.command, json: false } };
    for (const args of [['--unknown'], ['--', '--help'], ['--json'], ['--debug']]) {
      assert.throws(() => parse(command, args, {}));
    }
  });

  it('should map either input spelling onto the same list and stop parsing at --', () => {
    for (const argv of [
      ['a b', 'c'],
      ['-i', 'a b', '--input=c'],
    ]) {
      const input = parse(merge, argv, { MERGE_INPUT: 'wrong,files' });
      assert(input.action === 'run');
      assert.deepEqual(input.options.input, ['a b', 'c']);
    }
    const tail = parse(merge, ['--', '-h', '--compact'], {});
    assert(tail.action === 'run');
    assert.deepEqual(tail.options.input, ['-h', '--compact']);
    assert.throws(() => parse(merge, ['--input', 'a', 'b'], {}), /either/);
    assert.throws(() => parse(merge, ['a'], {}), /at least 2/);
  });
  it('should support positional-only arguments without leaking flags', () => {
    const cli = {
      name: 'cat',
      command: {
        description: 'read',
        options: { path: { type: 'list', default: [], positional: 'only', description: 'paths' } },
        run() {
          return '';
        },
      },
    } as const;
    assert.throws(() => parse(cli, ['--path', 'file'], {}), /unknown/);
    const input = parse(cli, ['file'], {});
    assert(input.action === 'run');
    assert.deepEqual(input.options.path, ['file']);
  });
  it('should use singular and plural nouns for required lists', () => {
    for (const positional of [false, true]) {
      for (const minItems of [1, 2]) {
        const input = { ...merge.command.options.input, positional, minItems };
        const cli = { name: 'join', command: { description: 'join', options: { input } } };
        const noun = positional ? '<file> argument' : 'value';
        assert.throws(() => parse(cli, [], {}), {
          message:
            'expected at least ' +
            minItems +
            ' ' +
            noun +
            (minItems === 1 ? '' : 's') +
            (positional ? '' : ' for --input'),
        });
      }
    }
  });

  it('should derive scoped names and honor an explicit mapping or empty inherited list', () => {
    const cli = {
      name: 'brew-gen',
      command: {
        description: 'filter',
        options: {
          'package-type': {
            type: 'list',
            env: 'BREWGEN_PACKAGE_TYPES',
            default: ['brew'],
            description: 'types',
          },
          exclude: { type: 'list', env: true, default: [], description: 'excluded packages' },
          format: {
            type: 'string',
            choices: ['text', 'json'],
            default: 'text',
            description: 'format',
          },
        },
        run() {
          return '';
        },
      },
    } as const;
    const input = parse(cli, [], { BREWGEN_PACKAGE_TYPES: '', BREW_GEN_EXCLUDE: 'a, b' });
    assert(input.action === 'run');
    assert.deepEqual(input.options, { 'package-type': [], exclude: ['a', 'b'], format: 'text' });
    assert.throws(() => parse(cli, ['--format=invalid'], {}), /one of/);
  });
  it('should only permit options from the selected operation', () => {
    const cli = {
      name: 'inspect',
      command: {
        description: 'inspect',
        options: {
          file: { type: 'string', default: '', description: 'path' },
          url: { type: 'string', default: '', description: 'source' },
          timeout: { type: 'number', default: 10, description: 'timeout' },
        },
        forms: [
          { required: ['file'], optional: [], outcome: 'read a path' },
          { required: ['url'], optional: ['timeout'], outcome: 'fetch a URL' },
        ],
        run() {
          return '';
        },
      },
    } as const;
    assert.throws(() => parse(cli, ['--file=a', '--timeout=3'], {}), /exactly one/);
    assert.throws(() => parse(cli, [], {}), /exactly one/);
    assert.equal(parse(cli, ['--url=x', '--timeout=3'], {}).action, 'run');
  });
});
