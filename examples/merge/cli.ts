import { defineCommand, literal } from '@tanaab/clikit';
import arrays from './arrays.md' with { type: 'text' };
import { combine } from './engine.js';

export const command = defineCommand({
  name: 'merge',
  description: 'merge JSON files from left to right. **later files win.**',

  options: {
    input: {
      type: 'list',
      short: 'i',
      metavar: 'file',
      positional: true,
      minItems: 2,
      env: true,
      default: [],
      description: 'add a file',
      help: 'use positional paths or repeated `--input` flags. either replaces the **whole** inherited list.',
    },
    arrays: {
      type: 'string',
      short: 'a',
      metavar: 'mode',
      env: true,
      default: 'auto',
      description: 'choose an array strategy',
      help: arrays,
    },
    compact: {
      type: 'boolean',
      env: true,
      default: false,
      description: 'print JSON on one line',
      help: 'use `--compact=false` to restore indentation for one run.',
    },
  },

  environment: {
    DEBUG: 'select `merge` to trace the file count and array strategy.',
  },
  examples: [
    {
      name: 'apply local settings',
      description: 'the base service is named `atlas`. the local file changes its port.',
      outcome: 'keep atlas and switch to port 8080',
      command: 'merge base.json local.json',
    },
    {
      name: 'keep tags from both files',
      description: 'use `concat` when the order matters and duplicates are acceptable.',
      outcome: 'keep stable, api and local in order',
      command: 'merge base.json local.json --arrays concat',
    },
  ],
  notes: [
    '**write to a new file.** redirecting to an input path truncates it before the command reads it.',
    literal('📁 expand **/*.json in your shell before calling merge.'),
  ],

  run({ options, debug, warn }) {
    const { input, arrays, compact } = options;
    debug(`files=${input.length} arrays=${arrays}`);
    if (new Set(input).size < input.length)
      warn('a file appears more than once. repeated inputs are merged in order.');
    return combine(input, arrays, compact);
  },
});

export const cli = { name: 'merge', command };
