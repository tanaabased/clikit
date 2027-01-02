<!--
model-template: readme.md.mtpl.txt
model-template-partials: [readme-standard.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

<h1 align="center"><code>clikit</code></h1>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./clikit-dark.png" />
    <img src="./clikit-light.png" alt="clikit" width="180" />
  </picture>
</p>

<p align="center">
  A kit for building consistent CLIs in TypeScript, Bash and PowerShell.
  Give every tool the same conventions for flags, help, errors and output.
</p>

<p align="center">
  <a href="https://github.com/tanaabased/clikit/tree/main"><img src="https://img.shields.io/badge/DEV-main-blue" alt="clikit development branch" /></a>
  <a href="https://github.com/tanaabased/clikit/actions/workflows/pr-examples-tests.yml?query=event%3Apull_request"><img src="https://img.shields.io/github/actions/workflow/status/tanaabased/clikit/pr-examples-tests.yml?event=pull_request&amp;label=LEIA" alt="clikit examples tested with Leia" /></a>
</p>

<p align="center">
  <a href="#usage"><img src="https://img.shields.io/badge/TYPESCRIPT-Bun%20%2B%20Node.js-6f42c1" alt="TypeScript library for Bun and Node.js" /></a>
  <a href="starters/items.sh"><img src="https://img.shields.io/badge/STARTER-Bash-6f42c1" alt="Bash starter" /></a>
  <a href="starters/items.ps1"><img src="https://img.shields.io/badge/STARTER-PowerShell-6f42c1" alt="PowerShell starter" /></a>
</p>

## Overview

Once people learn one of your tools, they know how to explore the next. They can skim quick help for the common case, open the full reference for examples or send JSON to a script.

For a simple command on one operating system, copy a standalone [Bash or PowerShell starter](docs/authoring.md#start-from-a-shell-script). For a cross-platform CLI, use the TypeScript library with Bun or Node.js. You define the commands and write their handlers. clikit parses input, generates help and runs the selected command.

- **[Keep startup fast as you add commands](#performance).** Even with 1,500 commands, clikit can show help without loading a single command handler.
- **[Write help once](docs/authoring.md#write-the-help).** Generate usage, quick help (`-h`), full help (`--help`) and a Markdown manual from the same command definition. Write longer explanations and examples in Markdown.
- **[Make inputs predictable](docs/authoring.md#accept-files-and-options).** Declare typed flags and positional arguments. Explicit values override environment variables, which override defaults.
- **[Keep JSON clean](docs/commands.md#report-a-check-result).** Return one result for both formatted terminal output and `--json`. Warnings and [recovery steps](docs/api.md#diagnostic) go to stderr so scripts can read stdout directly.
- **[Group related commands](examples/codex-tools/README.md).** Share flags, give commands aliases and show help at each level. The Codex Tools preview shows how `cloud` groups `package` and `verify`.
- **[Choose which commands to load](docs/commands.md#load-settings-and-command-providers).** Layer flags, environment variables and JSON or YAML files in the order you choose. Enable optional commands per installation. Built-in help stays available even if a settings file breaks.

## Documentation

1. [Installation](#installation)
2. [Quickstart](#quickstart)
3. [Usage](#usage)
4. [Write a single-command CLI](docs/authoring.md)
5. [Build a multi-command CLI](docs/commands.md)
6. [Merge in Bun, Bash and PowerShell](examples/merge/README.md)
7. [API reference](docs/api.md)
   1. [<ins>Commands and output</ins>](docs/api.md#tanaabclikit)
   2. [<ins>Manuals and manifests</ins>](docs/api.md#tanaabclikitdocs)
   3. [<ins>Configuration</ins>](docs/api.md#tanaabclikitconfig)
8. [Performance](#performance)
9. [Issues, questions and support](#issues-questions-and-support)
10. [Contributing](CONTRIBUTING.md)
11. [Changelog](#changelog)
12. [Security](#security)
13. [License](#license)

## Quickstart

After [setting up a checkout](CONTRIBUTING.md#install), try the port example from the repository root. It never opens a socket.

```sh
# should print {"port":3000}
PORT=4000 bun examples/port.ts --port 3000 --json

# should show quick usage and the declared default
bun examples/port.ts -h

# should explain PORT and show a runnable example
bun examples/port.ts --help

# should show the arguments for a nested command without running it
bun examples/codex-tools/codex-tools.ts cloud verify --help
```

## Installation

For a TypeScript project, install the 0.1 release line with Bun or npm. If the registry only lists `0.0.0-stage`, use the [checkout instructions](CONTRIBUTING.md#install) to try the examples.

```sh
bun add "@tanaab/clikit@^0.1.0"
# or
npm install "@tanaab/clikit@^0.1.0"
```

For Bash or PowerShell, copy [items.sh](starters/items.sh) or [items.ps1](starters/items.ps1). You can also find both scripts in `node_modules/@tanaab/clikit/dist/starters/` after installation.

<!-- model-template-partial: readme-standard.md.mtpl.txt -->

## Usage

Save this as `greet.ts` in your project or the checkout root. Run `bun greet.ts --name Leia` to print `hello Leia`. Add `--json` for `{"name":"Leia"}`.

```ts
import { defineCommand, run } from '@tanaab/clikit';

const command = defineCommand({
  description: 'greet someone by name.',
  options: {
    name: { type: 'string', description: 'choose a name', env: true, default: 'world' },
  },
  json: true,
  run({ options, debug }) {
    debug('preparing greeting');
    return { name: options.name };
  },
  format: ({ name }) => 'hello ' + name,
});

process.exitCode = await run({ name: 'greet', command });
```

`greet` runs the root command directly. `--name` wins over `GREET_NAME`, which wins over `world`. `--debug` sends diagnostics to stderr.

Try [Merge](examples/merge/README.md) to see how the [launcher](examples/merge/merge.ts) and the [command definition](examples/merge/cli.ts) work together. The same definition generates a Markdown manual without reading the input files.

```sh
# should keep the base service name and take the local port
bun examples/merge/merge.ts examples/merge/base.json examples/merge/local.json

# should generate the Merge manual without running the handler
bun -e 'import { renderMarkdown } from "@tanaab/clikit/docs"; import { cli } from "./examples/merge/cli.ts"; process.stdout.write(renderMarkdown(cli))'
```

<!-- /model-template-partial -->

## Performance

In a local benchmark, growing from 10 to 1,500 commands added **0.6 ms** to the median time to first output.

| Commands | Median time to first output |
| -------: | --------------------------: |
|       10 |                     19.9 ms |
|    1,000 |                     20.3 ms |
|    1,500 |                     20.5 ms |

We ran the same command in 31 fresh processes per size using Bun 1.4.4 on Apple silicon. Each process read a [prebuilt command manifest](docs/commands.md#cache-the-command-tree) and [loaded only the selected handler](docs/commands.md#load-the-handler-on-demand). The timings include process startup and exclude manifest generation. Run `bun run benchmark` in a [checkout](CONTRIBUTING.md#install) to [repeat the measurement](scripts/benchmark.ts) on your machine.

## Security

[Report a vulnerability privately](SECURITY.md#reporting-a-vulnerability). Keep the details out of public issues and pull requests.

## Issues, questions and support

[Search GitHub Issues](https://github.com/tanaabased/clikit/issues) for existing reports and answers. To report a bug or request a feature, [open an issue](https://github.com/tanaabased/clikit/issues/new/choose).

## Changelog

See the [changelog](CHANGELOG.md) for changes and [GitHub Releases](https://github.com/tanaabased/clikit/releases) for published versions.

## Maintainers

- [@pirog](https://github.com/pirog)

## Contributors

<a href="https://github.com/tanaabased/clikit/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=tanaabased/clikit" alt="Contributors" />
</a>

Made with [contrib.rocks](https://contrib.rocks).

## License

clikit is available under the [MIT License](LICENSE).
