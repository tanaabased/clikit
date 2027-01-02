#!/usr/bin/env bun
import { defineCommand, run } from '@tanaab/clikit';

const command = defineCommand({
  description: 'count items, dropping duplicates by default.',
  options: {
    item: { type: 'list', default: [], env: true, description: 'add an item' },
    force: { type: 'boolean', default: false, env: true, description: 'keep duplicate items' },
  },
  json: true,
  examples: [
    { command: 'bun examples/items.ts --item a --item b', outcome: 'count two distinct items' },
  ],
  run({ options: { item, force }, debug }) {
    debug('items=' + item.length);
    return { count: force ? item.length : new Set(item).size };
  },
  format: ({ count }) => 'collected ' + count,
});

process.exitCode = await run({ name: 'items', envPrefix: 'TANAAB', command });
