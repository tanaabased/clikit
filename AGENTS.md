<!--
model-template: AGENTS.md.mtpl.txt
model-template-partials: [agents-guides.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Agent instructions

## Scope

CLI Kit owns the single-command library and shell starters. Callers own their handlers, side effects and exit codes.

Use the ignored `.temp/` directory for experiments.

## Organization

Edit root TypeScript modules and `starters/`. The build emits JavaScript, declarations and versioned shell copies in `dist/`.

## Development

Use `bun` for local development and experiments. Use it to run JavaScript and TypeScript directly unless the host requires another runtime.
Run `bun install --frozen-lockfile` and `bun run test`. Check the installed package with both Node.js and Bun.

<!-- model-template-partial: agents-guides.md.mtpl.txt -->

## Making changes

Contributor guides live in `docs/contributing/`.

- Before changing a TypeScript command or its help, read [Build a TypeScript or JavaScript CLI](docs/contributing/typescript-cli.md).
- Before changing Bash or PowerShell starters, read [Build a shell CLI](docs/contributing/shell-cli.md).
- Before changing package contents or npm delivery, read [Configure npm releases](docs/contributing/npm-release.md).

If no guide covers the change, follow the repository's written instructions. Where they leave a choice open, match the conventions in nearby files that serve the same purpose.

<!-- /model-template-partial -->

## Documentation

Keep the first runnable example in [README.md](README.md) and checkout instructions in [CONTRIBUTING.md](CONTRIBUTING.md). Change them when the reader needs to do something differently.

## Validation

Run the affected spec first. For shipped changes, build and [test the tarball](CONTRIBUTING.md#testing). Never stage or publish a release as a test.
