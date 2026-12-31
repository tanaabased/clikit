import assert from 'node:assert/strict';

import { port } from './examples/port.js';
import { parse } from './parse.js';

describe('parse', () => {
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
        description: 'count',
        options: {
          force: { type: 'boolean', default: true, env: 'FORCE', description: 'force' },
          count: { type: 'number', default: 20, description: 'count' },
          item: { type: 'list', default: [], env: 'ITEM', description: 'item' },
        },
      },
      ['--force=false', '--count=0', '--item', 'a b', '--item', ''],
      { FORCE: 'on', ITEM: 'c,d' },
    );
    assert(input.action === 'run');
    assert.deepEqual(input.options, { force: false, count: 0, item: ['a b', ''] });
  });
  it('should reject unknown flags, positionals and disabled capabilities', () => {
    const command = { ...port, debug: undefined, json: false };
    for (const args of [['--unknown'], ['--', '--help'], ['--json'], ['--debug']]) {
      assert.throws(() => parse(command, args, {}));
    }
  });
});
