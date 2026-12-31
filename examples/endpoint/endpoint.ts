#!/usr/bin/env bun
import { createInterface } from 'node:readline/promises';
import { defineCommand, run } from '@tanaab/clikit';

const command = defineCommand({
  description: 'preview a local address without opening a socket.',
  options: {
    host: { type: 'string', default: 'localhost', env: true, description: 'choose a hostname' },
    port: {
      type: 'number',
      min: 0,
      max: 65535,
      default: 3000,
      env: 'PORT',
      description: 'choose a port',
    },
  },
  json: true,
  auto: true,
  examples: [
    { command: 'endpoint --host localhost --port 8080', outcome: 'print http://localhost:8080' },
  ],
  async run({ options: { host, port }, supplied, auto, fail }) {
    if (!auto && !supplied.has('host')) {
      const rl = createInterface({ input: process.stdin, output: process.stderr });
      try {
        host = (await rl.question('hostname [' + host + '] ')).trim() || host;
      } finally {
        rl.close();
      }
    }
    if (!host.trim()) fail('provide a hostname');
    if (!Number.isInteger(port)) fail('expected an integer port');
    return { host, port };
  },
  format: ({ host, port }) => 'http://' + host + ':' + port,
});

process.exitCode = await run({ name: 'endpoint', command });
