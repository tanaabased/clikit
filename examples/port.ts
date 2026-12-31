import { run, type Command } from '../index.js';
import { sourceVersion } from './source-version.js';

export const port = {
  version: sourceVersion,
  name: 'bun examples/port.ts',
  description: 'show the selected TCP port without opening a socket.',
  options: {
    port: {
      type: 'number',
      min: 1,
      max: 65535,
      default: 8080,
      env: 'PORT',
      description: 'select a TCP port',
    },
  },
  json: true,
  debug: { namespace: 'port', env: 'PORT_DEBUG' },
  examples: [
    { command: 'bun examples/port.ts --port 3000 --json', outcome: 'print port 3000 as JSON' },
  ],
} satisfies Command;

if (import.meta.main) {
  await run(
    port,
    ({ port }, debug) => {
      if (!Number.isInteger(port)) throw new Error('--port must be an integer');
      debug('selected port');
      return { port };
    },
    ({ port }) => 'port ' + port,
  ).catch((error) => {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  });
}
