import { run } from '../index.js';
import { sourceVersion } from './source-version.js';

await run(
  {
    version: sourceVersion,
    name: 'bun examples/items.ts',
    description: 'count items, dropping duplicates by default.',
    options: {
      item: {
        type: 'list',
        default: [],
        env: 'TANAAB_ITEM',
        description: 'add an item (repeatable)',
      },
      force: {
        type: 'boolean',
        default: false,
        env: 'TANAAB_FORCE',
        description: 'keep duplicate items',
      },
    },
    debug: { namespace: 'items', env: 'TANAAB_DEBUG' },
    json: true,
    examples: [
      {
        command: 'bun examples/items.ts --item a --item a --item b',
        outcome: 'count two distinct items',
      },
    ],
  },
  ({ item, force }, debug) => {
    debug('items=' + item.length);
    return { count: force ? item.length : new Set(item).size };
  },
  ({ count }) => 'collected ' + count,
).catch((error) => {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
});
