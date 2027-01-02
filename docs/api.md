<!--
model-template: readme-companion.md.mtpl.txt
model-template-partials: [readme-companion-api.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# clikit API

Use this reference to configure a single command or [a command tree](commands.md), control execution or render help without running it. For a walkthrough, see [Write a single-command CLI](authoring.md).

[Back to the README](../README.md)

<!-- model-template-partial: readme-companion-api.md.mtpl.txt -->

## Contents

- [`@tanaab/clikit`](#tanaabclikit) — Define a command, run it and render terminal output.
- [`@tanaab/clikit/docs`](#tanaabclikitdocs) — Generate a manual or a reusable command manifest.
- [`@tanaab/clikit/config`](#tanaabclikitconfig) — Load settings and discover optional commands.

<!-- Generated from JSDoc by bun run docs. -->

| `@tanaab/clikit`                      | Kind     | Purpose                                                                               |
| ------------------------------------- | -------- | ------------------------------------------------------------------------------------- |
| [`defineCommand`](#definecommand)     | Function | Infer option and result types without running the command or loading its handler.     |
| [`run`](#run)                         | Function | Dispatch one invocation and return its exit status after pending writes finish.       |
| [`renderUsage`](#renderusage)         | Function | Render just the usage heading and synopsis for the selected route.                    |
| [`renderHelp`](#renderhelp)           | Function | Render quick or full help for the root, a group or a single command.                  |
| [`renderTerminal`](#renderterminal)   | Function | Wrap Markdown for a terminal with optional ANSI styling.                              |
| [`literal`](#literal)                 | Function | Keep preformatted text intact in terminal help and fence it in the manual.            |
| [`Cli`](#cli)                         | Type     | Run one command under the executable name without a subcommand.                       |
| [`Command`](#command)                 | Type     | Pair a single handler with its options, help and optional result formatter.           |
| [`Options`](#options)                 | Type     | Map option names to definitions for a command or shared flags.                        |
| [`Option`](#option)                   | Type     | Define a flag, positional input or both, including its validation and fallback.       |
| [`Values`](#values)                   | Type     | Derive the types of resolved values from an option map.                               |
| [`Context`](#context)                 | Type     | Read resolved input, style the result and report diagnostics from a handler.          |
| [`Diagnostic`](#diagnostic)           | Type     | Explain a problem, its consequences and the steps to resolve it.                      |
| [`Runtime`](#runtime)                 | Type     | Replace process arguments, environment, streams or error handling for one invocation. |
| [`Theme`](#theme)                     | Type     | Override the colors used for actions, targets and diagnostics.                        |
| [`Block`](#block)                     | Type     | Write help as Markdown or preserve exact spacing with `literal`.                      |
| [`CommandTree`](#commandtree)         | Type     | Register commands, nested groups and aliases by route segment.                        |
| [`MultiCli`](#multicli)               | Type     | Share settings and global flags across a command tree.                                |
| [`LazyCommand`](#lazycommand)         | Type     | Defer loading a handler and its formatter until validation succeeds.                  |
| [`CommandManifest`](#commandmanifest) | Type     | Store command metadata and route indexes without executable code.                     |
| [`CachedCli`](#cachedcli)             | Type     | Pair a trusted manifest with a loader for the selected command.                       |

| `@tanaab/clikit/docs`               | Kind     | Purpose                                                             |
| ----------------------------------- | -------- | ------------------------------------------------------------------- |
| [`renderMarkdown`](#rendermarkdown) | Function | Generate a Markdown manual page without invoking a handler.         |
| [`createManifest`](#createmanifest) | Function | Validate a command tree and index its routes and aliases for reuse. |

| `@tanaab/clikit/config`               | Kind     | Purpose                                                                 |
| ------------------------------------- | -------- | ----------------------------------------------------------------------- |
| [`buildCli`](#buildcli)               | Function | Assemble a CLI from sources listed in descending order of priority.     |
| [`source`](#source)                   | Object   | Choose which flags, environment variables and settings files to read.   |
| [`CliSource`](#clisource)             | Type     | Supply settings, commands or a reader for one configuration layer.      |
| [`ConfigContext`](#configcontext)     | Type     | Read shared settings and lazily validate product settings in a handler. |
| [`CommandProvider`](#commandprovider) | Type     | Discover command metadata separately from loading the selected handler. |
| [`BuiltCli`](#builtcli)               | Type     | Pass the configured CLI to `run` or prepare it for a custom renderer.   |

<!-- /generated -->

## `@tanaab/clikit`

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

### `defineCommand`

`defineCommand(command)` returns the same [command](#command) with types inferred from its options and handler. It does not parse input or run the handler. Use it when defining a command separately from its launcher. Choose an inline handler or a [lazy command](#lazycommand).

### `run`

`run(cli, runtime?) → Promise<number>` parses the input, calls the handler and writes its result. Help and version requests skip the handler. Choose one root `command`, a `commands` map or a [configured CLI](#builtcli). Bare groups show quick help. The runner waits for writes and the [drain hook](#runtime) before returning.

| Status    | Meaning                                                                                              |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `0`       | The command completed or displayed help or a version.                                                |
| `1`       | Invalid input, an unhandled error or an output failure. Input errors include a usage hint on stderr. |
| `1`–`255` | A status from `setExitCode`, `fail` or `onError`. Invalid failure codes fall back to `1`.            |

### `renderUsage`

`renderUsage(cli, view?, settings?) → string` returns the usage heading and synopsis. The default view is `'quick'`. Use `'full'` to expand the flags for each form.

### `renderHelp`

`renderHelp(cli, view?, settings?) → string` returns the quick screen (`-h`) or full reference (`--help`). Both help renderers accept a CLI definition without a handler or formatter. Neither reads live option values. For either renderer, pass a route in the settings, as in `renderHelp(cli, 'full', { path: ['cloud', 'verify'] })`. Omit the path for the root.

### `renderTerminal`

`renderTerminal(markdown, settings?) → string` renders headings, paragraphs, emphasis, links, lists and fenced code for a terminal. Inline code becomes dim. Bold and italic text retain their emphasis when styling is enabled.

Try all three renderers with the [Merge definition](../examples/merge/cli.ts) from the checkout root.

```ts
import { literal, renderHelp, renderTerminal, renderUsage } from '@tanaab/clikit';
import { cli } from './examples/merge/cli.js';

const settings = { color: true, width: 72 };
const command = { ...cli.command, notes: [literal('base.json  →  local.json')] };
console.log(renderUsage(cli));
console.log(renderHelp({ ...cli, command }, 'full', settings));
console.log(renderTerminal('**Tip**  Use `--compact` for one line.', settings));
```

The three terminal renderers accept the same optional settings.

| Setting | Default                    | Effect                                         |
| ------- | -------------------------- | ---------------------------------------------- |
| `color` | `false`                    | Emit ANSI styling.                             |
| `width` | `80`                       | Wrap Markdown prose to the available columns.  |
| `theme` | CLI theme or Tanaab colors | Select a [palette](#theme) for this rendering. |

### `literal`

`literal(text)` returns a [block](#block) that preserves spacing, punctuation and line breaks. It skips Markdown parsing and wrapping. Plain output strips ANSI codes. The Markdown manual uses a fenced text block.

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

`Command<O, Result>` requires `description`, `options` and `run(context)`. The handler can return a string, a structured result, nothing or a promise. Use `format(result, context)` to turn structured output into human-readable text. Use the same `context.style` helpers as in `run`. The runner skips `format` for JSON. Return a serializable value when JSON is enabled. See the [preview formatter](../examples/codex-tools/plan.ts) for styled output.

| Optional field | Effect                                                                                                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`         | Internal identity. The CLI owns the public name.                                                                                                                                                   |
| `forward`      | Set to `true` to collect arguments after `--` in `context.forwarded`. Use `'required'` to require at least one. See [Forward arguments](commands.md#forward-arguments).                            |
| `aliases`      | Alternate spellings for a command in a [tree](#commandtree).                                                                                                                                       |
| `json`         | Use `--json` or `--json=false` to override `<PREFIX>_JSON`. JSON skips `format`. Pass `--json` before help or version for a JSON envelope.                                                         |
| `auto`         | Set to `true` to enable `--auto` for commands that prompt.                                                                                                                                         |
| `forms`        | Declare distinct operations with `outcome`, `required` and `optional` option keys. Forms require named inputs. One form must match the supplied named inputs. Defaults alone do not select a form. |
| `usage`        | Replace the `quick` or `full` synopsis without changing parsing.                                                                                                                                   |
| `environment`  | Add explanations keyed by environment variable. These entries document variables without reading them.                                                                                             |
| `examples`     | Supply `command` and `outcome` for each example. Optional `name` and `description` introduce it.                                                                                                   |
| `notes`        | Add an array of [blocks](#block) after the examples.                                                                                                                                               |
| `fullHelp`     | Replace the entire full reference and manual, including usage. Quick help stays independent.                                                                                                       |

### `Options`

`Record<string, Option>` maps each lowercase key to its definition. Use hyphens between words. The key `dry-run` creates `--dry-run`. The names `auto`, `debug`, `help`, `json` and `version` are reserved.

### `Option`

Each option needs a `type` and a short `description`. Provide a matching `default` except for strings that may be absent or are required. Add a `help` block for the full reference. Use a single letter or digit for `short`. Set `metavar` on a value option to change its display label.

| Type        | Value                                                    | Additional fields                                                                              |
| ----------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `'boolean'` | A switch or explicit value such as `--compact=false`     | Accepts on/off, true/false, yes/no, enabled/disabled and 1/0. Empty means off.                 |
| `'number'`  | A finite number                                          | Inclusive `min` and `max`.                                                                     |
| `'string'`  | One string or `undefined` when omitted without a default | `choices` restricts values. `required: true` requires a nonempty value and excludes a default. |
| `'list'`    | An ordered list of strings                               | `minItems` sets a minimum. One list can accept positional input.                               |

One string or list may be positional. Set `positional: true` for bare arguments or flags. Lists allow repeats. Mixing them fails. Use `positional: 'only'` for bare arguments without a flag or short alias. Omit it for flags only.

Explicit input takes precedence over the environment, then the default. Use `env: true` for an inferred name such as `MY_TOOL_DRY_RUN`, a string for an exact name or omit the field to skip lookup. Environment lists split on commas, trim whitespace and discard empty entries. Supplied values replace the entire list.

#### Boolean options

Omit switches to keep inherited settings from environment variables, configuration or defaults. Bare switches mean `true`. With `TOOL_JSON=1`, `tool` prints JSON, as do `tool --json` and `tool --json=true`. Run `tool --json=false` for text just once. In PowerShell, use `-Json:$false`.

When upgrading, replace `--no-json` with `--json=false` and generated negatives such as `--no-force` with `--force=false`. Check wrapper allowlists before rollout. clikit rejects undeclared switches before calling your handler.

Choose negative names only for distinct actions. For example, `--no-cache` and `--no-cache=true` bypass cache reads and writes. `--no-cache=false` cancels that bypass without enabling disabled caching. clikit never generates `--no-no-cache`.

### `Values`

`Values<O>` maps the declared option keys to their resolved value types. A list yields `readonly string[]`. Access a hyphenated key with brackets, such as `options['dry-run']`.

### `Context`

The handler receives `Context<O>`. Destructure the members you need.

| Member                            | Behavior                                                                                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `options`                         | Resolved [values](#values).                                                                                                                                                            |
| `path`                            | Canonical command segments, without the executable. Empty for a single command.                                                                                                        |
| `globals`                         | Resolved shared options, separate from local `options`.                                                                                                                                |
| `explicit`                        | Keys supplied on the command line, excluding environment values.                                                                                                                       |
| `supplied`                        | A read-only set of keys supplied by arguments or the environment, including explicit false and zero.                                                                                   |
| `auto`                            | Whether to skip routine prompts. JSON and unavailable interactive input enable it. Commands with prompts also check `--auto`, `<PREFIX>_AUTO`, `CI` and `NONINTERACTIVE`.              |
| `forwarded`                       | The exact arguments after the first `--` when forwarding is enabled. Otherwise an empty array.                                                                                         |
| `json`                            | Whether the caller requested one JSON result.                                                                                                                                          |
| `setExitCode(code)`               | Select a status from 0 through 255 and keep running. An invalid value becomes 1.                                                                                                       |
| `write(text)`                     | Stream text to stdout exactly as given. Await each write.                                                                                                                              |
| `writeJsonLine(value)`            | Write one JSON value and a newline to stdout. Await each record.                                                                                                                       |
| `debug(message)`                  | Write a scoped trace to stderr when enabled.                                                                                                                                           |
| `warn(message)`, `error(message)` | Write a labeled diagnostic to stderr and continue. Neither changes the exit status.                                                                                                    |
| `fail(message, code?)`            | Stop the handler and report one error. The default status is `1`.                                                                                                                      |
| `style`                           | Use `action` for verbs, `target` for destinations and `success`, `warning` or `error` for status labels. Use `bold` for titles, `dim` for secondary details and `italic` for emphasis. |

Debug selection checks `--debug`, the tool variable, `DEBUG` and finally `RUNNER_DEBUG=1`. Explicit off wins. Select a namespace with `--debug=merge` or a prefix with `DEBUG='tools:*'`. Exclude a match with `DEBUG='*,-merge'`.

When streaming, choose text or JSON Lines and return no result. If `json` is true, return a single value instead. The runner waits for queued writes before it drains. Use `setExitCode(1)` to report a failed check while returning its findings, as in [Report a check result](commands.md#report-a-check-result).

### `Diagnostic`

Pass a message string or an object to `warn`, `error` or `fail`. Only `message` is required. Use `reason` for the cause, `impact` for what changes, `steps` for ordered recovery instructions and `link` for further help. Include only information safe to display.

The [Codex Tools preview](../examples/codex-tools/plan.ts) warns before a sync and calls `fail(problem, 2)` for conflicting sources. Both print to stderr. A warning leaves the exit status alone.

In JSON mode, failures before output starts also write one object to stdout with `ok: false`, `status: 'error'`, `error` (the message), `exitCode` and any optional fields. Set `json: true` on the root definition to cover settings errors and unknown commands. A command can enable JSON for its own argument and handler errors. Flags after `--` never select the output format.

### `Runtime`

Pass a second object to `run` to replace process inputs and hooks for one invocation. All fields are optional.

| Field                          | Default or contract                                                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `argv`, `env`                  | Arguments after the launcher and the process environment. Supplied values replace each input.                                     |
| `entrypoint`                   | `process.argv[1]` for version detection.                                                                                          |
| `interactive`                  | True when stdin and stderr are terminals.                                                                                         |
| `stdout(text)`, `stderr(text)` | Write to the corresponding stream. Custom writers may return a promise.                                                           |
| `onError(error)`               | Return a [diagnostic](#diagnostic) with a numeric `code` synchronously or asynchronously. Explicit `fail` calls bypass this hook. |
| `drain()`                      | Complete pending work before exit. A failed hook preserves an earlier failure.                                                    |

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

## `@tanaab/clikit/docs`

Generate the same page from a command tree or a manifest. This example prints the manual for `tools status` without loading the handler.

```ts
import { createManifest, renderMarkdown } from '@tanaab/clikit/docs';

const manifest = createManifest({
  name: 'tools',
  commands: {
    status: { description: 'show the selected profile', options: {}, aliases: ['doctor'] },
  },
});

process.stdout.write(renderMarkdown(manifest, ['status']));
```

### `renderMarkdown`

`renderMarkdown(cli, path?)` returns an unwrapped Markdown string ending in a newline. It preserves authored Markdown and uses declared defaults. It never runs the handler. Use an array such as `['cache', 'sync']` to select one page. When `fullHelp` is present, it replaces that page.

### `createManifest`

`createManifest(cli)` accepts a [multi-command CLI](#multicli) or the same definitions with the handlers omitted, indexes aliases and returns a JSON-serializable snapshot without handler functions. Use `JSON.stringify` to write it at build time. This helper performs no file writes or discovery.

## `@tanaab/clikit/config`

Use a mapped flag to override a setting from the environment. This example prints `demo`. Change `argv` to `['status']` to print `team`.

```ts
import { run } from '@tanaab/clikit';
import { buildCli, source } from '@tanaab/clikit/config';

const cli = buildCli([
  source.flags({ profile: 'app.profile' }),
  source.env({ PROFILE: 'app.profile' }),
  {
    name: 'tools',
    cache: false,
    app: { profile: 'local' },
    commands: {
      status: {
        description: 'show the selected profile',
        options: {},
        async run({ config }) {
          return String((await config.app()).profile);
        },
      },
    },
  },
]);

process.exitCode = await run(cli, {
  argv: ['status', '--profile', 'demo'],
  env: { TOOLS_PROFILE: 'team' },
});
```

### `buildCli`

Pass the [result](#builtcli) of `buildCli<T>(sources)` to [`run`](#run). The sources resolve once per invocation. List them from highest to lowest priority, ending with the named CLI definition. See [Load settings and command providers](commands.md#load-settings-and-command-providers).

### `source`

Each helper describes one source. Include only the ones you need.

| Helper                  | Input                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| `source.flags(fields?)` | `--no-cache` and optional string flags such as `{ profile: 'app.profile' }`.              |
| `source.explicit()`     | A required file when the caller supplies `--config <file>`.                               |
| `source.env(fields?)`   | Prefixed `CACHE`, `CACHE_ROOT` and declared strings such as `{ PROFILE: 'app.profile' }`. |
| `source.user()`         | Optional `config.yaml` in the configuration directory.                                    |
| `source.managed()`      | Optional tool-managed `config.json` in the same directory.                                |
| `source.system()`       | Optional `/etc/<name>/config.yaml` or `%ProgramData%/<name>/config.yaml` on Windows.      |
| `source.file(path)`     | A required JSON or YAML file at the given priority.                                       |

Full help and the generated manual list the source priority, environment mappings and enabled settings flags. Only the mappings you declare create flags such as `--profile`.

The final definition supplies `name` and an optional `envPrefix`. Its `configDir` takes precedence over `<PREFIX>_CONFIG_DIR` when the environment source is active. The fallback is `~/.<name>`. Settings flags stop at `--`. A global or command option that accepts the same flag fails validation. A positional-only argument can still share its name.

### `CliSource`

Use a plain object or a [source helper](#source) before the final CLI definition. Set the name, version, environment prefix, global options, root help, configuration directory, path and array rules, and `parseApp` on the final definition only. Files can set `cache`, `cache-root`, `command-sources`, `theme`, `debug`, `auto`, `json` and product fields under `app`. Use kebab-case in files for camelCase keys declared in defaults. Omitted fields inherit. Objects merge by field and lists replace inherited lists, including when empty.

On the final definition, use `paths: ['app.dataRoot']` to resolve a path relative to the declaring file. Use `keyedArrays: ['app.servers']` for records with unique string or numeric IDs. Matching records merge by field and unmatched records remain. Programmatic sources may contribute commands and providers. Duplicate routes, aliases or provider IDs fail.

### `ConfigContext`

Annotate a separate handler with `ConfigContext<typeof inputs, Settings>` to add `config` to [`Context`](#context). Read shared settings from `config.cli`. The first call to `config.app()` runs the final definition’s `parseApp(data)` and shares its promise for this invocation. Without a parser the merged product object passes through. Validate external values before using them. Use `config.origin('theme.primary')` to find the winning source.

### `CommandProvider`

Follow the [Cloud provider](../examples/codex-tools/sources.ts) to register a provider under `providers` and enable it in `commandSources`. Its `discover()` returns a command map. Its `load(path)` receives the canonical path and returns a handler or module. Check that the path is still supported and use trusted imports. Keep secrets out of descriptions, defaults and revision strings.

Discovery metadata lives under `<configDir>/cache` by default. Set `cacheRoot` in a `buildCli` layer or `cache-root` in a settings file to change the directory. A cold run discovers immediately. After output, clikit checks each provider’s optional `revision()` string and rediscovers changed or unversioned providers. A failed refresh warns on stderr and keeps the prior catalog. Set `cache: false` to skip disk caching. With `source.flags()`, `--no-cache` bypasses cache reads and writes for this invocation regardless of source order. Give different installations or workspaces distinct cache roots if their providers differ.

### `BuiltCli`

For ordinary execution, pass this object directly to `run`. For a [custom manual](../examples/codex-tools/configured-manual.ts), await `prepare(runtime?)` to obtain `cli`, `config`, the remaining `argv` and `finish`. The prepared `cli` is a manifest for rendering. Pass the original `buildCli` result to `run` so handlers receive their configuration. After rendering, await `finish()` in a `finally` block to refresh discovery.

The root `--version` skips settings and discovery. If either fails, `run` can still show built-in help with a warning on stderr. Command execution and `prepare()` still fail. To inspect the static command tree alone, `buildCli` provides `builtins(runtime)`, which returns `cli` and the remaining `argv`.

<!-- /model-template-partial -->
