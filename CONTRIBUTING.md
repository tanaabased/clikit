<!--
model-template: CONTRIBUTING.md.mtpl.txt
model-template-partials: [contributing-guides.md.mtpl.txt]
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Contributing

Try changing the port default and checking both help views. For a first command, see the [quickstart](README.md#quickstart).

## Install

Use Bun 1 and Node.js 26 with npm. The shell checks use Bash, PowerShell 7, jq and ShellCheck. The [Brewfile](Brewfile) lists the development tools for Homebrew.

```sh
# should create a local checkout
git clone https://github.com/tanaabased/clikit.git
cd clikit

# should install the locked dependencies
bun install --frozen-lockfile --ignore-scripts

# should print port 3000
bun examples/port.ts --port 3000
```

## Development

Change `default` in [examples/port-command.ts](examples/port-command.ts). Run these from the checkout. Bun reads the source directly.

```sh
# should show the new default in both views
bun examples/port.ts -h
bun examples/port.ts --help
```

For a public export, write a short JSDoc summary on its declaration and add a level-three heading with the backticked export name under its import path in the [API reference](docs/api.md). Keep examples and field tables there. Run `bun run docs` to regenerate the index. Lint runs `bun run docs:check` to catch missing summaries, undocumented exports and a stale index.

## Testing

| Command                                                | Purpose                                    |
| ------------------------------------------------------ | ------------------------------------------ |
| `bun run --bun mocha input/parse.spec.ts`              | Check input resolution.                    |
| `bun run test`                                         | Run all unit and component tests.          |
| `bun run typecheck`                                    | Check source, scripts, examples and tests. |
| `bun run lint`                                         | Check code and formatting.                 |
| `shellcheck starters/items.sh examples/merge/merge.sh` | Check both Bash scripts.                   |
| `bun run test:examples`                                | Run all local Leia scenarios.              |

For package changes, test what a fresh project installs. The last command installs dependencies in a temporary directory and removes it on exit.

```sh
# should build the library, declarations and shell starters
bun run build

# should exercise the packed files under Node.js, Bun, Bash and PowerShell
archive="$(npm pack --ignore-scripts --silent)"
bun run test:package "$archive"
```

Pull requests run [static checks](.github/workflows/pr-linter.yml), [tests](.github/workflows/pr-unit-tests.yml), [examples](.github/workflows/pr-examples-tests.yml) and a [release dry run](.github/workflows/pr-release-tests.yml).

<!-- model-template-partial: contributing-guides.md.mtpl.txt -->

## Guides

Find your task or files below and follow the linked guide. Paths are relative to this document.

| Concern                    | Category | Applies to                                                                                                                  | Guide                                                                                                                                                                                               |
| -------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| README and reference pages | Docs     | • `README.md`<br>• `docs/authoring.md`<br>• `docs/api.md`                                                                   | [docs/contributing/readme.md](docs/contributing/readme.md) <!-- https://github.com/tanaabased/canon/blob/2fd171ed87656d22703267c1320741000f351fd4/guides/docs-readme.md -->                         |
| Module design              | Code     | Project-owned modules, public entrypoints and capability layout                                                             | [docs/contributing/typescript-module.md](docs/contributing/typescript-module.md) <!-- https://github.com/tanaabased/canon/blob/v1.1.0/guides/code-typescript-module.md -->                          |
| TypeScript commands        | Code     | • `examples/**/*.ts`<br>• `command.ts`<br>• `input/**/*.ts`<br>• `help/**/*.ts`<br>• `runtime/**/*.ts`<br>• `!**/*.spec.ts` | [docs/contributing/typescript-cli.md](docs/contributing/typescript-cli.md) <!-- https://github.com/tanaabased/canon/blob/2fd171ed87656d22703267c1320741000f351fd4/guides/code-typescript-cli.md --> |
| Leia scenarios             | Testing  | • `examples/*/README.md` and their scenario fixtures                                                                        | [docs/contributing/leia.md](docs/contributing/leia.md) <!-- https://github.com/tanaabased/canon/blob/2fd171ed87656d22703267c1320741000f351fd4/guides/test-leia-scenario.md -->                      |
| Shell commands             | Code     | • `starters/*.sh`<br>• `starters/*.ps1`<br>• `examples/merge/*.sh`<br>• `examples/merge/*.ps1`                              | [docs/contributing/shell-cli.md](docs/contributing/shell-cli.md) <!-- https://github.com/tanaabased/canon/blob/2fd171ed87656d22703267c1320741000f351fd4/guides/code-shell-cli.md -->                |
| GitHub Actions workflows   | CI       | • `.github/workflows/*.yml`<br>• `.github/workflows/*.yaml`                                                                 | [docs/contributing/github-workflow.md](docs/contributing/github-workflow.md) <!-- https://github.com/tanaabased/canon/blob/v1.1.0/guides/ci-github-workflow.md -->                                  |
| npm packaging              | Releases | • `package.json`<br>• `scripts/*.ts`<br>• `.github/workflows/*release*.yml`                                                 | [docs/contributing/npm-release.md](docs/contributing/npm-release.md) <!-- https://github.com/tanaabased/canon/blob/2fd171ed87656d22703267c1320741000f351fd4/guides/release-npm-package.md -->       |

If there’s no guide for your change, check the repository’s instructions and follow the examples in similar files nearby.

<!-- /model-template-partial -->

## Submitting changes

[Report vulnerabilities privately](SECURITY.md). Otherwise, search [existing issues](https://github.com/tanaabased/clikit/issues) and add a reproduction to a match before opening a new issue.

Open a pull request against `main`. Link the issue and show how you verified the change. Use a draft while work remains.
