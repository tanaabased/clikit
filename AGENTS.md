<!--
model-template: AGENTS.md.mtpl.txt
model-template-partials: [agents-guides.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Agent instructions

## Scope

The clikit package owns the TypeScript CLI library and shell starters. Callers own their handlers, side effects and exit codes.

Use the ignored `.temp/` directory for experiments.

## Organization

Keep the public exports in `index.ts`, `docs.ts` and `config.ts`, and the shared command contract in `command.ts`. Edit options and parsing in `input/`, terminal and Markdown rendering in `help/`, execution, routing and version detection in `runtime/`, and optional source loading and discovery in `config/`. Keep specs beside their owners. Edit shell originals in `starters/`. The build generates `dist/`.

## Development

Use `bun` for local development and experiments. Use it to run JavaScript and TypeScript directly unless the host requires another runtime.
Run `bun install --frozen-lockfile` and `bun run test`. Check the installed package with both Node.js and Bun.

<!-- model-template-partial: agents-guides.md.mtpl.txt -->

## Making changes

Contributor guides live in `docs/contributing/`.

- Before editing the README, single-command or multi-command guide, or API reference, read [Write a README](docs/contributing/readme.md).
- Before changing module boundaries, exports or file layout, read [Design a TypeScript or JavaScript module](docs/contributing/typescript-module.md).
- Before changing a TypeScript command or its help, read [Build a TypeScript or JavaScript CLI](docs/contributing/typescript-cli.md).
- Before changing Bash or PowerShell starters, read [Build a shell CLI](docs/contributing/shell-cli.md).
- Before changing runnable scenarios in `examples/*/README.md` or their fixtures, read [Write a Leia scenario](docs/contributing/leia.md).
- Before changing GitHub Actions workflows, read [Write a GitHub Actions workflow](docs/contributing/github-workflow.md).
- Before changing package contents or npm delivery, read [Configure npm releases](docs/contributing/npm-release.md).

If no guide covers the change, follow the repository's written instructions. Where they leave a choice open, match the conventions in nearby files that serve the same purpose.

<!-- /model-template-partial -->

## Documentation

Use [Tanaab’s documentation style](https://github.com/tanaabased/canon/blob/main/standards/documentation.md#style) for published prose, regardless of the author’s personal or agent voice. Use sentence case for headings, instructions, example introductions and API descriptions. Address the reader directly. Keep `clikit` lowercase and preserve identifiers, commands and captured output. Terminal help and diagnostics follow the CLI guide’s lowercase convention.

Keep the first runnable example in [README.md](README.md), the walkthroughs in [Write a single-command CLI](docs/authoring.md) and [Build a multi-command CLI](docs/commands.md), the public contract in the [API reference](docs/api.md) and checkout instructions in [CONTRIBUTING.md](CONTRIBUTING.md). Update only the pages affected by a change in how readers use the project.

## Validation

Run the affected spec first. The Codex Tools, Merge, endpoint and items scenarios are safe to run locally with `bun run test:examples`. For shipped changes, build and [test the tarball](CONTRIBUTING.md#testing). Never stage or publish a release as a test.
