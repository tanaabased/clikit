<!--
model-template: readme-companion.md.mtpl.txt
model-template-partials: [readme-companion-api.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# clikit API

Use this reference to configure a single command, control its execution or render help without running it. For a walkthrough, see [Write a single-command CLI](authoring.md).

[Back to the README](../README.md)

<!-- model-template-partial: readme-companion-api.md.mtpl.txt -->

## Usage

```ts
import { defineCommand, run } from '@tanaab/clikit';

const command = defineCommand({
  description: 'print a greeting.',
  options: {
    name: { type: 'string', default: 'world', env: true, description: 'choose a name' },
  },
  run({ options }) {
    return 'hello ' + options.name;
  },
});

const cli = { name: 'greet', command };
const status = await run(cli, { argv: ['--name', 'Leia'] });
```

This writes `hello Leia` and a newline to stdout. The returned status is `0`. In a launcher, use `process.exitCode = await run(cli)` to read the process arguments and return the status to the shell.

## Index

- **`@tanaab/clikit` functions** · [`defineCommand`](#definecommand), [`run`](#run), [`renderUsage`](#renderusage), [`renderHelp`](#renderhelp), [`renderTerminal`](#renderterminal), [`literal`](#literal)
- **`@tanaab/clikit` types** · [`Cli`](#cli), [`Command`](#command), [`Options`](#options), [`Option`](#option), [`Values`](#values), [`Context`](#context), [`Runtime`](#runtime), [`Theme`](#theme), [`Block`](#block), [`CommandTree`](#commandtree)
- **`@tanaab/clikit/docs`** · [`renderMarkdown`](#rendermarkdown)

## Functions

### `defineCommand`

`defineCommand(command)` returns the same [command](#command) with types inferred from its options and handler. It does not parse input or run the handler. Use it when defining a command separately from its launcher.

### `run`

`run(cli, runtime?) → Promise<number>` parses the input, calls the handler and writes its result. Help and version requests skip the handler. The runner waits for writes and the [drain hook](#runtime) before returning.

| Status    | Meaning                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `0`       | The command completed or displayed help or a version.                                                |
| `1`       | Invalid input, an unhandled error or an output failure. Input errors include a usage hint on stderr. |
| `1`–`255` | An explicit failure code from `fail` or `onError`. Invalid failure codes fall back to `1`.           |

### `renderUsage`

`renderUsage(cli, view?, settings?) → string` returns the usage heading and synopsis. The default view is `'quick'`. Use `'full'` to expand the flags for each form.

### `renderHelp`

`renderHelp(cli, view?, settings?) → string` returns the quick screen (`-h`) or full reference (`--help`). Both help renderers accept a CLI definition without a handler or formatter. Neither reads live option values.

### `renderTerminal`

`renderTerminal(markdown, settings?) → string` renders headings, paragraphs, emphasis, links, lists and fenced code for a terminal. Inline code becomes dim. Bold and italic text retain their emphasis when styling is enabled.

The three terminal renderers accept the same optional settings.

| Setting | Default                    | Effect                                         |
| ------- | -------------------------- | ---------------------------------------------- |
| `color` | `false`                    | Emit ANSI styling.                             |
| `width` | `80`                       | Wrap Markdown prose to the available columns.  |
| `theme` | CLI theme or Tanaab colors | Select a [palette](#theme) for this rendering. |

### `literal`

`literal(text)` returns a [block](#block) that preserves spacing, punctuation and line breaks. It skips Markdown parsing and wrapping. Plain output strips ANSI codes. The Markdown manual uses a fenced text block.

## Types

### `Cli`

`Cli<O, Result>` pairs one command with its executable settings. Only `name` and `command` are required.

| Field       | Default                                                     | Effect                                                                                |
| ----------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `name`      | Required                                                    | Public invocation and source of the default namespace and environment prefix.         |
| `command`   | Required                                                    | [Root handler and metadata](#command). The command name adds no extra argument.       |
| `envPrefix` | Uppercase CLI name with punctuation replaced by underscores | Prefix for inferred variable names.                                                   |
| `debug`     | Lowercase CLI name and `<PREFIX>_DEBUG`                     | Supply `{ namespace, env }` to override either value or `false` to disable debugging. |
| `theme`     | [Tanaab colors](#theme)                                     | Override one or more roles.                                                           |
| `version`   | Detected from the launcher                                  | A release stamp takes priority. Use it for a standalone executable.                   |

Version detection starts at the entrypoint. In a checkout, it runs `git describe --tags --match 'v[0-9]*' --always`. Installed commands use their package version. The fallback is `v0.0.0-unreleased`.

### `Command`

`Command<O, Result>` requires `description`, `options` and `run(context)`. The handler can return a string, a structured result, nothing or a promise. Use `format(result)` to turn structured output into human-readable text.

| Optional field | Effect                                                                                                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`         | Internal identity. The CLI owns the public name.                                                                                                                       |
| `json`         | Set to `true` to enable `--json`. This bypasses `format` and requires a JSON result.                                                                                   |
| `auto`         | Set to `true` to enable `--auto` for commands that prompt.                                                                                                             |
| `forms`        | Declare distinct operations with `outcome`, `required` and `optional` option keys. One form must match the supplied named inputs. Defaults alone do not select a form. |
| `usage`        | Replace the `quick` or `full` synopsis without changing parsing.                                                                                                       |
| `environment`  | Add explanations keyed by environment variable. These entries document variables without reading them.                                                                 |
| `examples`     | Supply `command` and `outcome` for each example. Optional `name` and `description` introduce it.                                                                       |
| `notes`        | Add an array of [blocks](#block) after the examples.                                                                                                                   |
| `fullHelp`     | Replace the entire full reference and manual, including usage. Quick help stays independent.                                                                           |

### `Options`

`Record<string, Option>` maps each lowercase key to its definition. Use hyphens between words. The key `dry-run` creates `--dry-run`. The names `auto`, `debug`, `help`, `json` and `version` are reserved.

### `Option`

Each option needs a `type`, a matching `default` and a short `description`. Add a `help` block for the full reference. A single-character `short` adds an alias. Set `metavar` on a value option to change its display label.

| Type        | Value                                                | Additional fields                                                              |
| ----------- | ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| `'boolean'` | A switch or explicit value such as `--compact=false` | Accepts on/off, true/false, yes/no, enabled/disabled and 1/0. Empty means off. |
| `'number'`  | A finite number                                      | Inclusive `min` and `max`.                                                     |
| `'string'`  | A single string                                      | `choices` restricts accepted values.                                           |
| `'list'`    | An ordered list of strings                           | `minItems` sets a minimum. One list can accept positional input.               |

Set `positional: true` for bare arguments or repeated flags. Mixing them fails. Use `positional: 'only'` for bare arguments without a flag or short alias. Omit it for flags only.

Explicit input takes precedence over the environment, then the default. Use `env: true` for an inferred name such as `MY_TOOL_DRY_RUN`, a string for an exact name or omit the field to skip lookup. Environment lists split on commas, trim whitespace and discard empty entries. Supplied values replace the entire list.

### `Values`

`Values<O>` maps the declared option keys to their resolved value types. A list yields `readonly string[]`. Access a hyphenated key with brackets, such as `options['dry-run']`.

### `Context`

The handler receives `Context<O>`. Destructure the members you need.

| Member                            | Behavior                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options`                         | Resolved [values](#values).                                                                                                                                               |
| `supplied`                        | A read-only set of keys supplied by arguments or the environment, including explicit false and zero.                                                                      |
| `auto`                            | Whether to skip routine prompts. JSON and unavailable interactive input enable it. Commands with prompts also check `--auto`, `<PREFIX>_AUTO`, `CI` and `NONINTERACTIVE`. |
| `debug(message)`                  | Write a scoped trace to stderr when enabled.                                                                                                                              |
| `warn(message)`, `error(message)` | Write a labeled diagnostic to stderr and continue. Neither changes the exit status.                                                                                       |
| `fail(message, code?)`            | Stop the handler and report one error. The default status is `1`.                                                                                                         |
| `style`                           | Apply `action`, `target`, `success`, `warning` or `error` to human-readable output.                                                                                       |

Debug selection checks `--debug`, the tool variable, `DEBUG` and finally `RUNNER_DEBUG=1`. Explicit off wins. Select a namespace with `--debug=merge` or a prefix with `DEBUG='tools:*'`. Exclude a match with `DEBUG='*,-merge'`.

### `Runtime`

Pass a second object to `run` to replace process inputs and hooks for one invocation. All fields are optional.

| Field                          | Default or contract                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| `argv`, `env`                  | Arguments after the launcher and the process environment. Supplied values replace each input.       |
| `entrypoint`                   | `process.argv[1]` for version detection.                                                            |
| `interactive`                  | True when stdin and stderr are terminals.                                                           |
| `stdout(text)`, `stderr(text)` | Write to the corresponding stream. Custom writers may return a promise.                             |
| `onError(error)`               | Return `{ message, code }` synchronously or asynchronously. Explicit `fail` calls bypass this hook. |
| `drain()`                      | Complete pending work before exit. A failed hook preserves an earlier failure.                      |

### `Theme`

Use six-digit hex colors or `green`, `yellow` and `red`. Defaults are `primary: '#00c88a'`, `secondary: '#db2777'`, `success: 'green'`, `warning: 'yellow'` and `error: 'red'`. The runner styles each terminal stream independently. `FORCE_COLOR=1` enables redirected styling. A nonempty `NO_COLOR` disables both.

### `Block`

Use a Markdown string for prose or [`literal(text)`](#literal) for preformatted text. In Bun, import a Markdown file with `with { type: 'text' }`.

### `CommandTree`

This experimental type describes a nested map of commands. It is for planning only. The runner accepts a single root command and cannot dispatch subcommands.

## Documentation

### `renderMarkdown`

Import `renderMarkdown(cli)` from `@tanaab/clikit/docs`. It returns an unwrapped Markdown string ending in a newline. It preserves authored Markdown and uses declared defaults. It never runs the handler. When `fullHelp` is present, it replaces the generated manual.

<!-- /model-template-partial -->
