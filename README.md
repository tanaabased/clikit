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
  Change a flag’s default once. Get the same value in your command, terminal help and Markdown manual.
</p>

<p align="center">
  <a href="https://github.com/tanaabased/clikit/tree/main"><img src="https://img.shields.io/badge/DEV-main-blue" alt="clikit development branch" /></a>
</p>

## Overview

Choose a starter based on the number of commands and where they need to run.

- **Multiple commands or operating systems** — write TypeScript in Bun. You can also run the built JavaScript on Node.js. See how to [resolve a port](examples/port-command.ts) or [count items and return JSON](examples/items.ts).
- **One operating system, one simple command** — copy the [Bash](starters/items.sh) or [PowerShell](starters/items.ps1) starter and adapt its options, help and handler. Both scripts run without Bun.

Try the [Codex Tools pilot](examples/codex-tools/README.md) for nested commands, aliases and help at each level. It prints a plan without changing your installation. Start with the [configured launcher](docs/commands.md#load-settings-and-command-providers) to load settings and discover optional commands. If a settings file is broken, `--help` still lists built-in commands.

For scripts, enable [JSON output](docs/api.md#diagnostic) to return one result on stdout, even for an unknown command or invalid option. Warnings and usage hints go to stderr.

## Documentation

- [Installation](#installation)
- [Quickstart](#quickstart)
- [Write a command](docs/authoring.md)
- [Build a multi-command CLI](docs/commands.md)
- [API reference](docs/api.md) · [Commands and output](docs/api.md#tanaabclikit) · [Manuals and manifests](docs/api.md#tanaabclikitdocs) · [Configuration](docs/api.md#tanaabclikitconfig)
- [Merge in Bun, Bash and PowerShell](examples/merge/README.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
- [Security](#security)

## Quickstart

After [setting up a checkout](CONTRIBUTING.md#install), try the port example from the repository root. It never opens a socket.

```sh
# should print {"port":3000}
PORT=4000 bun examples/port.ts --port 3000 --json

# should show quick usage and the declared default
bun examples/port.ts -h

# should explain PORT and show a runnable example
bun examples/port.ts --help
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

## Security

[Report a vulnerability privately](SECURITY.md). Keep the details out of public issues and pull requests.

## Contributors

<a href="https://github.com/tanaabased/clikit/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=tanaabased/clikit" alt="Contributors" />
</a>

Made with [contrib.rocks](https://contrib.rocks).
