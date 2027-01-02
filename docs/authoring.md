<!--
model-template: readme-companion.md.mtpl.txt
model-template-partials: [readme-companion-standard.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Write a single-command CLI

Use the [greeting example](../README.md#usage) for a command that fits in one file. Follow this walkthrough to build a command with two input forms, a shared handler and a manual.

[Back to the README](../README.md)

- [Run Merge in Bun](#run-merge-in-bun)
- [Accept files and options](#accept-files-and-options)
- [Write the help](#write-the-help)
- [Report warnings and failures](#report-warnings-and-failures)
- [Start from a shell script](#start-from-a-shell-script)

<!-- model-template-partial: readme-companion-standard.md.mtpl.txt -->

## Run Merge in Bun

After [installing the dependencies](../CONTRIBUTING.md#install), run these commands from the checkout root.

```sh
cd examples/merge

# should keep the base service name and use the local port
bun merge.ts base.json local.json

# should show the preferred invocation and short option descriptions
bun merge.ts -h

# should explain both input forms, array strategies and environment variables
bun merge.ts --help
```

The [launcher](../examples/merge/merge.ts) owns process execution. Only the launcher calls `run`.

```ts
#!/usr/bin/env bun
import { run } from '@tanaab/clikit';
import { cli } from './cli.js';

process.exitCode = await run(cli);
```

The [definition](../examples/merge/cli.ts) exports `{ name: 'merge', command }`. Tests and the manual generator import this object without reading arguments or merging files. The CLI name supplies the executable in help. The command’s optional name is internal, so `merge base.json local.json` passes both paths directly to the handler.

## Accept files and options

Declare the input once in `command.options`.

```ts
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
```

The key creates `--input`. The alias `-i` and the help label `<file>` are independent of positional binding. Choose the [input mode](api.md#option) that fits your command.

| `positional` | Accepted input                                      |
| ------------ | --------------------------------------------------- |
| Omitted      | `--input base.json --input local.json`              |
| `'only'`     | `base.json local.json`. Remove the short alias too. |
| `true`       | Either form. Mixing the two produces an error.      |

With `env: true`, Merge reads `MERGE_INPUT`. Either command-line form replaces the entire list. For example, try overriding both the files and the array strategy from `examples/merge/`.

```sh
# should keep stable, api and local in order
MERGE_INPUT=missing.json MERGE_ARRAYS=first bun merge.ts -i base.json -i local.json -a concat
```

Use [`forms`](api.md#command) when two operations accept different options. For example, a file reader might accept a timeout only for URLs. The first form supplies the quick synopsis. Each full synopsis gets its own optional flags.

```ts
forms: [
  { outcome: 'inspect a local file', required: ['file'], optional: [] },
  { outcome: 'inspect a remote URL', required: ['url'], optional: ['timeout'] },
],
```

See [Boolean options](api.md#boolean-options) for inherited defaults and one-run overrides such as `--json=false`.

## Write the help

Keep the option’s `description` short enough for a single row in `-h`. Use `help` for the explanation that appears after the default, range or environment mapping in `--help`. For example, Merge imports [the array strategy notes](../examples/merge/arrays.md) as text.

```ts
import arrays from './arrays.md' with { type: 'text' };

const strategy = {
  type: 'string',
  default: 'auto',
  description: 'choose an array strategy',
  help: arrays,
} as const;
```

If TypeScript needs a declaration for that import, copy [markdown.d.ts](../examples/markdown.d.ts). Backticks display as dim text. Bold and italic emphasis carry over to styled terminals. To preserve spacing and punctuation, use [`literal`](api.md#literal).

| To change                     | Set                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------- |
| The synopsis in one view      | `usage.quick` or `usage.full`. The renderer adds the heading.                 |
| The introduction to full help | `description` on the command.                                                 |
| Shared environment guidance   | `environment` keyed by variable name. Keep an option’s mapping on the option. |
| An example                    | `command` and `outcome` in `examples`. Add a name or description for context. |
| Caveats                       | One block per entry in `notes`.                                               |
| The entire reference          | `fullHelp`. You maintain usage, defaults and examples in this document.       |

To replace the full reference, import [a complete Markdown document](../examples/merge/full-help.md) or supply literal text. Neither changes quick help or parsing.

```ts
import { literal } from '@tanaab/clikit';
import { cli } from './cli.js';
import fullHelp from './full-help.md' with { type: 'text' };

const custom = { ...cli, command: { ...cli.command, fullHelp } };
const exact = {
  ...cli,
  command: { ...cli.command, fullHelp: literal('🛠  merge <base.json> <local.json>') },
};
```

Preview the generated usage, help screen and manual separately.

```ts
import { renderHelp, renderUsage } from '@tanaab/clikit';
import { renderMarkdown } from '@tanaab/clikit/docs';
import { cli } from './cli.js';

const synopsis = renderUsage(cli);
const reference = renderHelp(cli, 'full', { color: true, width: 72 });
const manual = renderMarkdown(cli);
```

## Report warnings and failures

Return the main result from the handler. Use the [context](api.md#context) for diagnostics. Run these examples in `examples/merge/` and compare their exit codes.

```sh
# should warn on stderr, write JSON to stdout and exit with status 0
bun merge.ts base.json base.json --compact

# should report the unreadable file on stderr and exit with status 1
bun merge.ts base.json missing.json
```

Use `warn` for a recoverable problem. Use `fail(message, code)` to stop with a specific status. Throwing an error also stops the command. The [runtime hooks](api.md#runtime) let a host handle unexpected failures and flush pending writes.

For structured output, see how [the port command](../examples/port-command.ts) formats one result for people and JSON consumers. For prompts, see how [the endpoint command](../examples/endpoint/endpoint.ts) checks `auto` and `supplied` before asking for a hostname.

## Start from a shell script

For a simple command targeting one operating system, copy [items.sh](../starters/items.sh) or [items.ps1](../starters/items.ps1). The packaged copies live in `node_modules/@tanaab/clikit/dist/starters/`.

1. Rename the script. If you copied a packaged version, clear `SCRIPT_VERSION`. Point the version helper at your checkout and stamp your own release copy.
2. Edit the Bash option loop or PowerShell `param` block. Replace the `TANAAB_*` names and defaults. Preserve explicit false values when applying environment fallbacks.
3. Replace `run_cli` or `Invoke-RunCli` with your handler. Edit both native help views alongside the parser.
4. Try `-h`, full help (`--help` or `-Help`), an invalid option and an inherited switch turned off. Check stdout, stderr and status separately.

Compare [merge.sh](../examples/merge/merge.sh) and [merge.ps1](../examples/merge/merge.ps1) for equivalent inputs. These examples call Bun for the JSON merge. The standalone starters require only their own shell.

<!-- /model-template-partial -->
