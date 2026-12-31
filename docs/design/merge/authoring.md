# Merge · single-command design

**Design proposal** · The current [library](../../../README.md#usage) takes a definition, handler and formatter separately. The examples below explore a new interface. The shell excerpts show just the parts a command author would edit.

## Bun

Put the facts needed to parse a command alongside its handler. Keep longer prose in [merge.md](merge.md). Here `combine` is the application function that reads JSON files and returns formatted JSON text.

```ts
import { defineCommand, main } from '@tanaab/clikit';
import details from './merge.md' with { type: 'text' };
import { combine } from './engine.js';

export const merge = defineCommand({
  name: 'merge',
  description: 'merge two or more JSON files from left to right.',
  details,
  debug: { namespace: 'merge:cli', env: 'MERGE_DEBUG' },
  options: {
    input: {
      type: 'list',
      short: 'i',
      metavar: 'file',
      positional: true,
      minItems: 2,
      env: 'MERGE_INPUT',
      default: [],
      description: 'add a file',
    },
    arrays: {
      type: 'string',
      short: 'a',
      metavar: 'mode',
      env: 'MERGE_ARRAYS',
      default: 'auto',
      description: 'choose an array strategy',
    },
    compact: {
      type: 'boolean',
      env: 'MERGE_COMPACT',
      default: false,
      description: 'print JSON on one line',
    },
  },

  run({ options, debug }) {
    const { input, arrays, compact } = options;
    debug(`files=${input.length} arrays=${arrays}`);
    return combine(input, arrays, compact);
  },
});

if (import.meta.main) process.exitCode = await main(merge);
```

`defineCommand` lets TypeScript infer the handler's options. The positional form and repeated `--input` flags both populate `options.input`. Either replaces the inherited list. Mixing the forms is an error. The minimum count applies after resolving flags, environment and defaults.

### Help and the manual

| Source             | What it controls                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Command definition | Preferred usage, alternate inputs, aliases, option order, short descriptions, defaults and environment mappings |
| Optional Markdown  | Longer explanations, examples, caveats and notes                                                                |
| CLI Kit            | Common controls, spacing, wrapping, headings, styles and output streams                                         |

Generate `-h` from the definition alone. Assemble `--help` and the manual from the same sections. Omit empty sections. For a small command, omit `details` entirely.

For example, quick help needs one row for the array strategy.

```text
  -a, --arrays <mode>   choose an array strategy [default: auto]
```

Full help starts with the generated label, summary, default and environment mapping. The explanation from the `--arrays` section in [merge.md](merge.md) follows immediately.

```text
  -a, --arrays <mode>

  choose an array strategy. defaults to auto. overrides MERGE_ARRAYS.

  auto matches objects by id and other values by index. choose a strategy for
  the entire merge.
```

Use ordinary level-two headings for Description, Options, Environment, Examples and Notes. Under Options or Environment, a level-three heading names an existing long flag or shared variable. Reject unknown names and duplicate sections during checks. Keep `MERGE_ARRAYS` beside `--arrays` and shared controls like `DEBUG` under Environment. Leave usage and defaults to the definition.

Render inline code dim, strong text bold and emphasis italic where supported. Preserve lists and literal code blocks. Plain output keeps the content and indentation. The theme owns heading colors. Authors never need color tags or escape sequences.

### Running a command

The handler takes a context object. Destructure only what the command uses.

- Return the primary result for stdout. A string needs no formatter.
- Use `debug(message)` for scoped tracing and `warn(message)` for a recoverable problem. Both go to stderr.
- Use `fail(message, code)` to stop with a specific status. The runner catches the failure and reports it once. Unexpected throws default to status 1. Reserve `error(message)` for commands that can continue after reporting a failure.
- Keep output writers and error reporting replaceable at the runner boundary. Await the handler, pending writes and cleanup before returning a status. Let the entrypoint set `process.exitCode`.

One command is enough for this design. A future multi-command root needs its own name, help and global options. It can hold child commands explicitly. A future discovery cache can store metadata and module paths separately from executable handlers.

## Bash

Copy a standalone starter. Edit its declarations and handler. This excerpt assumes the starter supplies `CLI_DIR` and the helpers. The sample worker accepts the array strategy, `on` or `off`, then one argument per path.

```bash
configure_cli() {
  cli_description 'merge JSON files from left to right.'
  cli_debug_env MERGE_DEBUG
  cli_list input --short i --metavar file --positional --min-items 2 \
    --env MERGE_INPUT --description 'add a file'
  cli_string arrays --short a --metavar mode --default auto \
    --env MERGE_ARRAYS --description 'choose an array strategy'
  cli_switch compact --env MERGE_COMPACT --description 'print JSON on one line'
  cli_example 'keep all three tags' base.json local.json --arrays concat
}

run_cli() {
  cli_debug "files=${#input[@]} arrays=$arrays compact=$compact"
  exec bun "$CLI_DIR/../worker.ts" "$arrays" "$compact" "${input[@]}"
}
```

## PowerShell

Keep native parameter binding and the common `-Debug` switch. Edit the parameters, their help and environment settings, and the handler. The starter checks whether the caller bound a switch before considering an environment fallback. That keeps `-Compact:$false` meaningful.

```powershell
[CmdletBinding(PositionalBinding = $false)]
param(
  [Parameter(Position = 0, ValueFromRemainingArguments)]
  [string[]]$Source,
  [string]$Arrays,
  [switch]$Compact,
  [Alias('h')][switch]$Usage,
  [switch]$Help,
  [switch]$Version
)

$Command = @{
  Description = 'merge JSON files from left to right.'
  DebugEnv = 'MERGE_DEBUG'
  Options = @{
    Source = @{ Env = 'MERGE_INPUT'; MinItems = 2; Description = 'supply a PowerShell array' }
    Arrays = @{ Env = 'MERGE_ARRAYS'; Default = 'auto'; Description = 'choose an array strategy' }
    Compact = @{ Env = 'MERGE_COMPACT'; Description = 'print JSON on one line' }
  }
}

function Invoke-Main($Options) {
  $files = $Options.Source
  $mode = if ($Options.Compact) { 'on' } else { 'off' }
  Write-Debug "files=$($files.Count) arrays=$($Options.Arrays) compact=$mode"
  & bun "$PSScriptRoot/../worker.ts" $Options.Arrays $mode @files
  exit $LASTEXITCODE
}
```

Both shell examples use Bun to call the Merge worker. An ordinary shell command can replace that line with its own work. Keep shell help self-contained and reserve Markdown parsing for the Bun library.
