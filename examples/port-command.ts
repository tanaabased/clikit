import { defineCommand } from '@tanaab/clikit';

export const port = {
  name: 'port',
  command: defineCommand({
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
    examples: [
      { command: 'bun examples/port.ts --port 3000 --json', outcome: 'print port 3000 as JSON' },
    ],
    run({ options: { port }, debug, fail }) {
      if (!Number.isInteger(port)) fail('--port must be an integer');
      debug('selected port');
      return { port };
    },
    format: ({ port }) => 'port ' + port,
  }),
};
