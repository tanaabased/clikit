# Build a multi-command CLI

Start with the [Codex Tools pilot](../examples/codex-tools/README.md). From the checkout root, run the following commands. The pilot only prints plans.

```sh
bun examples/codex-tools/codex-tools.ts
bun examples/codex-tools/codex-tools.ts cloud -h
bun examples/codex-tools/codex-tools.ts cloud verify --help
bun examples/codex-tools/codex-tools.ts --json cloud verify --package ./pkg
```

## Choose a starting point

For one command, start with [Merge](../examples/merge/cli.ts). For a group of commands, copy the [Codex Tools launcher](../examples/codex-tools/codex-tools.ts) and replace its [command map](../examples/codex-tools/commands.ts). Start with the [cached launcher](../examples/codex-tools/cached.ts) when a large catalog would otherwise require importing many files on every invocation.

## Register commands

Pass `commands` to [run](api.md#run). The keys supply the words after the executable. Each group lists its immediate children. Import another package’s command and register it under a key the same way.

```ts
import { defineCommand, run } from '@tanaab/clikit';

const status = defineCommand({
  aliases: ['doctor'],
  description: 'inspect the selected profile',
  options: {},
  run({ globals }) {
    return { profile: globals.profile };
  },
  format: ({ profile }) => 'profile ' + profile,
});

process.exitCode = await run({
  name: 'tools',
  json: true,
  globals: {
    profile: { type: 'string', default: 'local', env: true, description: 'select a profile' },
  },
  commands: { status },
});
```

Save this as `tools.ts`. Both `bun tools.ts --profile test doctor` and `bun tools.ts status --profile test` print `profile test`. Add `--json` to get `{"profile":"test"}`. Return the object directly. The runner serializes it and sends diagnostics to stderr.

Use a single [command](authoring.md) when the executable itself is the entire invocation. A one-entry `commands` map still requires a command name.

To add commands programmatically, assemble the map before calling `run`. For example, `commands: { status, cloud: { commands: cloudCommands } }` puts an imported map under `tools cloud`. Give each contributor a distinct key. Spreading two maps with the same key would silently overwrite one command before clikit sees it.

## Load the handler on demand

Prefer `load: () => import('./handler.js')` for commands with their own dependencies. Inside the module, use ordinary static imports. For a small function already in scope, use `run: handler`. If you select the function at invocation time, use `load: () => handler`. The loader chooses a handler. The handler receives the command context.

In [cloud.ts](../examples/codex-tools/cloud.ts), the `verify` command accepts one optional config path and requires `--package`. Keep these definitions and help in the command file. Move expensive imports into the handler module.

```ts
// verify.ts
import { defineCommand } from '@tanaab/clikit';

export const inputs = {
  config: { type: 'string', positional: 'only', metavar: 'config', description: 'choose a config' },
  package: {
    type: 'string',
    required: true,
    metavar: 'directory',
    description: 'select a package',
  },
} as const;

export const verify = defineCommand({
  description: 'preview package verification',
  options: inputs,
  load: () => import('./handler.js'),
});
```

```ts
// handler.ts
import { basename } from 'node:path';
import type { Context } from '@tanaab/clikit';
import type { inputs } from './verify.js';

export function run({ options, debug }: Context<typeof inputs>) {
  debug('preparing verification');
  return { directory: basename(options.package), config: options.config };
}

export function format(result: ReturnType<typeof run>) {
  return 'check ' + result.directory;
}
```

Register it with `commands: { cloud: { commands: { verify } } }`. The module loads only after a valid invocation. Its imports can be ordinary static imports. For a split Bun build, use `bun build --target=bun --splitting --outdir=dist tools.ts` and distribute the entire output directory.

## Write help once

Write long explanations in Markdown. The [cache group](../examples/codex-tools/cache.ts) imports [sync.md](../examples/codex-tools/sync.md) as a note. The terminal renders the emphasis. The generated reference preserves the original Markdown and adds the synopsis, flags, defaults and examples.

```sh
bun examples/codex-tools/codex-tools.ts cache sync --help
bun examples/codex-tools/manual.ts cache sync
```

## Cache the command tree

The `--json` flag prints the result of one invocation. [`createManifest(cli)`](api.md#createmanifest) exports the whole command tree for later use, without calling any handlers.

When a large CLI spends time importing definitions, generate a [manifest](../examples/codex-tools/manifest.ts) alongside the build. Run these commands from the checkout root.

```sh
mkdir -p .temp
bun examples/codex-tools/manifest.ts > .temp/commands.json
bun examples/codex-tools/cached.ts .temp/commands.json cache sync --help
bun examples/codex-tools/cached.ts .temp/commands.json cache sync --dry-run --json
```

The [cached launcher](../examples/codex-tools/cached.ts) reads the metadata without importing the command files. This pilot uses one plan handler for every path. For distinct handlers, select a trusted import by canonical path.

```ts
async function load(path: readonly string[]) {
  switch (path.join(' ')) {
    case 'cloud verify':
      return import('./handler.js');
    default:
      throw new Error('missing handler for ' + path.join(' '));
  }
}
```

Regenerate the manifest whenever the command set or help changes. Keep it with the matching application build and leave credentials and machine-specific values out of defaults.
