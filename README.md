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

> [!IMPORTANT]
> The npm entry for `@tanaab/clikit` is a placeholder. [Run the examples from a checkout](CONTRIBUTING.md#install) until the first release.

## Overview

clikit currently supports single-command CLIs. Choose a starter based on where the command needs to run.

- **Multiple operating systems** — write one TypeScript command in Bun. You can also run the built JavaScript on Node.js. See how to [resolve a port](examples/port.ts) or [count items and return JSON](examples/items.ts).
- **One operating system, one simple command** — copy the [Bash](starters/items.sh) or [PowerShell](starters/items.ps1) starter and adapt its options, help and handler. Both scripts run without Bun.

Multi-command support is planned for Bun.

## Quickstart

After [setup](CONTRIBUTING.md#install), try the port example from the repository root. It never opens a socket.

```sh
# should print {"port":3000}
PORT=4000 bun examples/port.ts --port 3000 --json

# should show quick usage and the declared default
bun examples/port.ts -h

# should explain PORT and show a runnable example
bun examples/port.ts --help
```

<!-- model-template-partial: readme-standard.md.mtpl.txt -->

## Usage

Save this as `greet.ts` in the checkout root and run `bun greet.ts --name Leia` to print `hello Leia`. Add `--json` to get `{"name":"Leia"}`.

```ts
import { run } from './index.js';

await run(
  {
    name: 'bun greet.ts',
    description: 'greet someone by name.',
    options: {
      name: { type: 'string', description: 'choose a name', env: 'NAME', default: 'world' },
    },
    json: true,
  },
  ({ name }) => ({ name }),
  ({ name }) => 'hello ' + name,
);
```

To generate a reference without running the handler, pass the same definition to `renderMarkdown`.

```sh
# should print the port manual as Markdown
bun -e 'import { renderMarkdown } from "./docs.ts"; import { port } from "./examples/port.ts"; process.stdout.write(renderMarkdown(port))'
```

<!-- /model-template-partial -->

## Security

[Report a vulnerability privately](SECURITY.md). Keep the details out of public issues and pull requests.

## Contributors

<a href="https://github.com/tanaabased/clikit/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=tanaabased/clikit" alt="Contributors" />
</a>

Made with [contrib.rocks](https://contrib.rocks).
