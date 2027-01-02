<!--
model-template: readme-companion.md.mtpl.txt
model-template-partials: [readme-companion-standard.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Build a multi-command CLI

Use a command tree to share flags and help across related commands. Add settings and command providers when installations need different commands.

[Back to the README](../README.md)

- [Choose a starting point](#choose-a-starting-point)
- [Register commands](#register-commands)
- [Report a check result](#report-a-check-result)
- [Forward arguments](#forward-arguments)
- [Load the handler on demand](#load-the-handler-on-demand)
- [Write help once](#write-help-once)
- [Cache the command tree](#cache-the-command-tree)
- [Load settings and command providers](#load-settings-and-command-providers)

<!-- model-template-partial: readme-companion-standard.md.mtpl.txt -->

## Choose a starting point

Start with the [Codex Tools pilot](../examples/codex-tools/README.md). From the checkout root, run the following commands. The pilot only prints plans.

```sh
bun examples/codex-tools/codex-tools.ts
bun examples/codex-tools/codex-tools.ts cloud -h
bun examples/codex-tools/codex-tools.ts cloud verify --help
bun examples/codex-tools/codex-tools.ts --json cloud verify --package ./pkg
```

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

## Report a check result

A check can find drift and still produce a useful report. Return the findings and set the exit code separately. For a command with `json: true`, the runner serializes the same result and skips `format`.

```ts
import { defineCommand } from '@tanaab/clikit';

export const check = defineCommand({
  description: 'report changed files',
  options: { changed: { type: 'list', default: [], description: 'name a changed file' } },
  json: true,
  run({ options, setExitCode }) {
    if (options.changed.length) setExitCode(1);
    return { changed: options.changed };
  },
  format: ({ changed }) => changed.length + ' files changed',
});
```

Use [`fail`](api.md#diagnostic) when the command cannot produce a result. To see a structured failure, run `bun examples/codex-tools/configured.ts install ./plugin --repo-root ./other --json`. The preview reports both sources, suggests a fix and exits with status 2.

## Forward arguments

Use `forward: 'required'` for a wrapper that needs a child command. Save this preview as `tools.ts`. It prints the arguments without executing them.

```ts
import { defineCommand, run } from '@tanaab/clikit';

const exec = defineCommand({
  description: 'preview an invocation',
  forward: 'required',
  options: {
    service: {
      type: 'string',
      positional: 'only',
      required: true,
      metavar: 'service',
      description: 'choose a service',
    },
  },
  async run({ options, forwarded, writeJsonLine }) {
    await writeJsonLine({ service: options.service, argv: forwarded });
  },
});

process.exitCode = await run({ name: 'tools', commands: { exec } });
```

Run `bun tools.ts exec web -- echo "two words" "" --help`. The service is `web` and the forwarded array is `["echo","two words","","--help"]`. Pass this array directly to a child process and use `setExitCode` for its status. Keep the named command before the separator because Bun can consume a leading `--` when starting a script.

Use `forward: true` when the tail is optional. Omit `forward` to keep treating words after `--` as positional input.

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

export function format(result: ReturnType<typeof run>, { style }: Context<typeof inputs>) {
  return style.action('check') + ' ' + style.target(result.directory);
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

## Load settings and command providers

Use [`buildCli`](api.md#buildcli) when the available commands or settings depend on the installation. Keep a fixed command map for a CLI that always has the same commands. The [configured Codex Tools pilot](../examples/codex-tools/sources.ts) adds Cloud on demand. Try it from the checkout root.

```sh
bun examples/codex-tools/configured.ts cloud verify --help
bun examples/codex-tools/configured.ts --config examples/codex-tools/offline.json -h
bun examples/codex-tools/configured.ts --profile demo doctor --json
bun examples/codex-tools/configured-manual.ts cloud verify
```

The pilot’s `--profile` sets one field, `app.profile`. The `--config` option loads a JSON or YAML file that can also set the theme, enable providers and configure discovery caching. Both are opt-in. See `--help` for the enabled settings.

Start with the CLI definition as the final source. Put the highest priority first. Omit any source you don't want to load.

```ts
import { run } from '@tanaab/clikit';
import { buildCli, source } from '@tanaab/clikit/config';

const cli = buildCli<{ profile: string }>([
  source.flags({ profile: 'app.profile' }),
  source.explicit(),
  source.env({ PROFILE: 'app.profile' }),
  source.user(),
  source.managed(),
  source.system(),
  {
    name: 'tools',
    app: { profile: 'local' },
    parseApp(data) {
      if (typeof data.profile !== 'string') throw new Error('expected a profile name');
      return { profile: data.profile };
    },
    commands: {
      status: {
        description: 'show the selected profile',
        options: {},
        async run({ config }) {
          return (await config.app()).profile;
        },
      },
    },
  },
]);

process.exitCode = await run(cli);
```

Save this as `tools.ts`. With `TOOLS_PROFILE=ci bun tools.ts status --profile demo`, the flag wins and prints `demo`. Pass `--config tools.yaml` to select a file above the environment. A caller can also put a plain object above `source.explicit()` to override the file.

```yaml
app:
  profile: work
theme:
  primary: '#127354'
```

Use `config.origin('app.profile')` to inspect which source supplied a value. Pass the result of `await config.app()` to your library to reuse the validated settings. Help skips the product parser.

### Add optional commands

Register providers in code. Give each a stable ID in `providers` and list the enabled IDs in `commandSources`. The [Cloud provider](../examples/codex-tools/sources.ts) imports definitions during discovery and checks the selected path before importing the handler. Supply a revision that changes whenever the metadata changes, including changes to any imported help. Omit it to rediscover after every invocation.

In a settings file, use `command-sources: []` to disable all optional commands. The built-in commands stay available. With `source.flags()` enabled, run `tools --no-cache -h` to discover commands immediately without reading or updating the saved catalog. A normal run refreshes changed providers after output for the next invocation.

<!-- /model-template-partial -->
