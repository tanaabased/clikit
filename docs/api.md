<!--
model-template: readme-companion.md.mtpl.txt
model-template-partials: [readme-companion-api.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# clikit API

Use this reference to configure a single command or [a command tree](commands.md), control execution or render help without running it. For a walkthrough, see [Write a single-command CLI](authoring.md).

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
- **`@tanaab/clikit` types** · [`Cli`](#cli), [`Command`](#command), [`Options`](#options), [`Option`](#option), [`Values`](#values), [`Context`](#context), [`Runtime`](#runtime), [`Theme`](#theme), [`Block`](#block), [`CommandTree`](#commandtree), [`MultiCli`](#multicli), [`LazyCommand`](#lazycommand), [`CommandManifest`](#commandmanifest), [`CachedCli`](#cachedcli)
- **`@tanaab/clikit/config`** · [`buildCli`](#buildcli), [`source`](#source), [`CliSource`](#clisource), [`ConfigContext`](#configcontext), [`CommandProvider`](#commandprovider), [`BuiltCli`](#builtcli)
- **`@tanaab/clikit/docs`** · [`renderMarkdown`](#rendermarkdown), [`createManifest`](#createmanifest)

## Functions

### `defineCommand`

`defineCommand(command)` returns the same [command](#command) with types inferred from its options and handler. It does not parse input or run the handler. Use it when defining a command separately from its launcher.

### `run`

`run(cli, runtime?) → Promise<number>` parses the input, calls the handler and writes its result. Help and version requests skip the handler. Choose one root `command`, a `commands` map or a [configured CLI](#builtcli). Bare groups show quick help. The runner waits for writes and the [drain hook](#runtime) before returning.

| Status    | Meaning                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `0`       | The command completed or displayed help or a version.                                                |
| `1`       | Invalid input, an unhandled error or an output failure. Input errors include a usage hint on stderr. |
| `1`–`255` | An explicit failure code from `fail` or `onError`. Invalid failure codes fall back to `1`.           |

### `renderUsage`

`renderUsage(cli, view?, settings?) → string` returns the usage heading and synopsis. The default view is `'quick'`. Use `'full'` to expand the flags for each form.

### `renderHelp`

`renderHelp(cli, view?, settings?) → string` returns the quick screen (`-h`) or full reference (`--help`). Both help renderers accept a CLI definition without a handler or formatter. Neither reads live option values. For either renderer, pass a route in the settings, as in `renderHelp(cli, 'full', { path: ['cloud', 'verify'] })`. Omit the path for the root.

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
| `json`         | Enable `--json` and `--no-json`. These override `<PREFIX>_JSON`. JSON skips `format`. Pass `--json` before help or version for a JSON envelope.                        |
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

Each option needs a `type` and a short `description`. Provide a matching `default` except for strings that may be absent or are required. Add a `help` block for the full reference. A single-character `short` adds an alias. Set `metavar` on a value option to change its display label.

| Type        | Value                                                    | Additional fields                                                                              |
| ----------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `'boolean'` | A switch or explicit value such as `--compact=false`     | Accepts on/off, true/false, yes/no, enabled/disabled and 1/0. Empty means off.                 |
| `'number'`  | A finite number                                          | Inclusive `min` and `max`.                                                                     |
| `'string'`  | One string or `undefined` when omitted without a default | `choices` restricts values. `required: true` requires a nonempty value and excludes a default. |
| `'list'`    | An ordered list of strings                               | `minItems` sets a minimum. One list can accept positional input.                               |

One string or list may be positional. Set `positional: true` for bare arguments or flags. Lists allow repeats. Mixing them fails. Use `positional: 'only'` for bare arguments without a flag or short alias. Omit it for flags only.

Explicit input takes precedence over the environment, then the default. Use `env: true` for an inferred name such as `MY_TOOL_DRY_RUN`, a string for an exact name or omit the field to skip lookup. Environment lists split on commas, trim whitespace and discard empty entries. Supplied values replace the entire list.

### `Values`

`Values<O>` maps the declared option keys to their resolved value types. A list yields `readonly string[]`. Access a hyphenated key with brackets, such as `options['dry-run']`.

### `Context`

The handler receives `Context<O>`. Destructure the members you need.

| Member                            | Behavior                                                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options`                         | Resolved [values](#values).                                                                                                                                               |
| `path`                            | Canonical command segments, without the executable. Empty for a single command.                                                                                           |
| `globals`                         | Resolved shared options, separate from local `options`.                                                                                                                   |
| `explicit`                        | Keys supplied on the command line, excluding environment values.                                                                                                          |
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

Map each lowercase route segment to a command or a group with its own `commands`. Use letters, digits and hyphens. Add `aliases: ['doctor']` to a leaf or group. Aliases must be unique among siblings. The canonical key determines the displayed path and debug namespace.

### `MultiCli`

Supply `name` and a `commands` map. The CLI accepts the same version, debug, environment prefix and theme settings as [Cli](#cli). Set `json` or `auto` at the root to enable it throughout the tree. Root and group help accept `description`, `usage`, `examples`, `notes`, `environment` and `fullHelp`.

Use `globals` for optional named [options](#options) available before, between and after command segments. Local flags follow the leaf. Avoid duplicate names, short flags and environment mappings. The environment prefix stays the same throughout the tree.

### `LazyCommand`

Pass `load: () => import('./handler.js')` in place of `run` and `format`. The module must export `run` and may export `format`. A loader can also return a handler function, directly or through a promise. For a function you already have, use `run: handler`. The runner awaits it after parsing and validation. Import failures use the same error and drain hooks as handler failures.

### `CommandManifest`

The versioned JSON data returned by [createManifest](#createmanifest) includes route indexes, option definitions and help. Pass it directly to the help or Markdown renderers. Rebuild it with the application when commands or their metadata change.

### `CachedCli`

Combine a trusted [manifest](#commandmanifest) with `load(path)` to execute it. The loader receives canonical segments and returns the same function or module as a [lazy command](#lazycommand). Use a known set of imports. See the [cached launcher](../examples/codex-tools/cached.ts).

## Configuration

### `buildCli`

Import `buildCli<T>(sources)` from `@tanaab/clikit/config`. Pass the result to [`run`](#run). The sources resolve once per invocation. List them from highest to lowest priority, ending with the named CLI definition. See [Load settings and command providers](commands.md#load-settings-and-command-providers).

### `source`

Each helper describes one source. Include only the ones you need.

| Helper                  | Input                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `source.flags(fields?)` | `--cache`, `--no-cache`, `--cache-root <path>`, `--refresh-cache` and mapped string flags such as `{ profile: 'app.profile' }`. |
| `source.explicit()`     | A required file when the caller supplies `--config <file>`.                                                                     |
| `source.env(fields?)`   | Prefixed `CACHE`, `CACHE_ROOT` and declared strings such as `{ PROFILE: 'app.profile' }`.                                       |
| `source.user()`         | Optional `config.yaml` in the configuration directory.                                                                          |
| `source.managed()`      | Optional tool-managed `config.json` in the same directory.                                                                      |
| `source.system()`       | Optional `/etc/<name>/config.yaml` or `%ProgramData%/<name>/config.yaml` on Windows.                                            |
| `source.file(path)`     | A required JSON or YAML file at the given priority.                                                                             |

The final definition supplies `name` and an optional `envPrefix`. Its `configDir` takes precedence over `<PREFIX>_CONFIG_DIR` when the environment source is active. The fallback is `~/.<name>`. Settings flags stop at `--`. Reserve their names in the launcher and keep command-specific options in command definitions.

### `CliSource`

Use a plain object or a [source helper](#source). Files can set `cache`, `cache-root`, `command-sources`, `theme`, `debug`, `auto`, `json` and product fields under `app`. Use kebab-case in files for camelCase keys declared in defaults. Omitted fields inherit. Objects merge by field and lists replace inherited lists, including when empty.

On the final definition, use `paths: ['app.dataRoot']` to resolve a path relative to the declaring file. Use `keyedArrays: ['app.servers']` for records with unique string or numeric IDs. Matching records merge by field and unmatched records remain. Programmatic sources may contribute commands and providers. Duplicate routes, aliases or provider IDs fail.

### `ConfigContext`

Annotate a separate handler with `ConfigContext<typeof inputs, Settings>` to add `config` to [`Context`](#context). Read shared settings from `config.cli`. The first call to `config.app()` runs the final definition’s `parseApp(data)` and shares its promise for this invocation. Without a parser the merged product object passes through. Validate external values before using them. Use `config.origin('theme.primary')` to find the winning source.

### `CommandProvider`

Register a provider under `providers` and enable it in `commandSources`. Its `discover()` returns a command map. Its `load(path)` receives the canonical path and returns a handler or module. Check that the path is still supported and use trusted imports. Keep secrets out of descriptions, defaults and revision strings.

Discovery metadata lives under `<configDir>/cache` by default. A cold run discovers immediately. After output, clikit checks each provider’s optional `revision()` string and rediscovers changed or unversioned providers. A failed refresh warns on stderr and keeps the prior catalog. Set `cache: false` to skip disk caching. Give different installations or workspaces distinct cache roots if their providers differ.

### `BuiltCli`

For ordinary execution, pass this object directly to `run`. For a [custom manual](../examples/codex-tools/configured-manual.ts), await `prepare(runtime?)` to obtain `cli`, `config`, the remaining `argv` and `finish`. Render the prepared `cli` and await `finish()` in a `finally` block to refresh discovery.

## Documentation

### `renderMarkdown`

Import `renderMarkdown(cli, path?)` from `@tanaab/clikit/docs`. It returns an unwrapped Markdown string ending in a newline. It preserves authored Markdown and uses declared defaults. It never runs the handler. Use an array such as `['cache', 'sync']` to select one page. When `fullHelp` is present, it replaces that page.

### `createManifest`

Import `createManifest(cli)` from `@tanaab/clikit/docs`. It accepts a [multi-command CLI](#multicli) or the same definitions with the handlers omitted, indexes aliases and returns a JSON-serializable snapshot without handler functions. Use `JSON.stringify` to write it at build time. This helper performs no file writes or discovery.

<!-- /model-template-partial -->
