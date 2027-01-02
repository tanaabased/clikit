<!--
model-template: leia-example.md.mtpl.txt
model-template-partials: []
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Preview a Codex Tools command

Explore the command tree from [Codex Tools](https://github.com/tanaabased/codex-tools) without touching an installation. Every operation stops at a [plan](plan.ts). Run these examples from this directory with Bash, Bun and jq.

Choose a launcher to see how clikit finds the same commands. None of them calls the installed Codex Tools.

| Launcher                           | How it finds commands                                                                                                                                                         |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`codex-tools.ts`](codex-tools.ts) | Imports a fixed [command map](commands.ts) with Cloud included.                                                                                                               |
| [`configured.ts`](configured.ts)   | Runs the CLI assembled in [`sources.ts`](sources.ts) with [`@tanaab/clikit/config`](../../docs/api.md#tanaabclikitconfig). A provider adds Cloud when the profile enables it. |
| [`cached.ts`](cached.ts)           | Reads a manifest produced by [`manifest.ts`](manifest.ts) and loads the preview handler on demand.                                                                            |

The configured launcher looks for `config.yaml` and `config.json` in the checkout’s ignored `.temp/codex-tools/` directory and stores discovery metadata under `catalog/`. Use `--no-cache` to skip discovery cache reads and writes for one run.

`--config offline.json` loads a [settings file](offline.json) that disables Cloud and sets the profile name to `offline`. The pilot’s `--profile demo` only changes the name shown by `status`. It leaves Cloud disabled.

In `bun configured.ts --config preview.yaml cloud verify build.yaml --package ./pkg`, [`preview.yaml`](preview.yaml) configures the CLI. The plan lists `build.yaml` as the input to Cloud verification. The preview never opens that file.

## Testing

```bash
# should resolve a profile through the configured status alias
CODEX_TOOLS_PROFILE=team bun configured.ts doctor --json | jq -e '.command == "status" and .values.profile == "team"'

# should let an explicit file override the environment
CODEX_TOOLS_PROFILE=team bun configured.ts --config offline.json status --json | jq -e '.values.profile == "offline"'

# should prefer an explicit profile flag over the file
bun configured.ts --config offline.json status --profile demo --json | jq -e '.values.profile == "demo"'

# should omit Cloud when the selected profile disables it
bun configured.ts --config offline.json --json -h | jq -e '.help | contains("cloud") | not'

# should show identical Cloud help with and without the discovery cache
bun configured.ts --no-cache cloud verify --help | diff - <(bun configured.ts cloud verify --help)

# should document the optional settings file in full help
bun configured.ts --help | grep -F -- '--config <file>'

# should show built-in commands when the settings file is missing
bun configured.ts --config missing.yaml --json -h | jq -e '.help | contains("status") and (contains("cloud") | not)'

# should return one JSON error for a missing Cloud argument
code=0
report="$(bun configured.ts cloud verify --json)" || code=$?
test "$code" -eq 1
jq -se 'length == 1 and .[0].exitCode == 1 and .[0].error == "--package is required"' <<< "$report"

# should reject a missing package directory before a settings flag
code=0
report="$(bun configured.ts cloud verify --package --no-cache cloud.config.js --json)" || code=$?
test "$code" -eq 1
jq -e '.error == "--package requires a value"' <<< "$report"

# should keep the CLI settings file separate from the positional Cloud config
bun configured.ts --config preview.yaml cloud verify build.yaml --package ./pkg --json |
  jq -e '.command == "cloud verify" and .values.config == "build.yaml"'

# should describe the discovered command and its settings in the manual
manual="$(bun configured-manual.ts cloud verify)"
grep -F 'verify skills in an extracted release' <<< "$manual"
grep -F -- '--no-cache' <<< "$manual"
grep -F 'CODEX_TOOLS_PROFILE' <<< "$manual"

# should list the alias alongside its command
./codex-tools.ts | grep -F 'status (doctor)'

# should show only the next command level
./codex-tools.ts cloud | grep -F 'verify skills in an extracted release'

# should show the optional config and required directory
./codex-tools.ts cloud verify -h | grep -F 'cloud verify [<config>] --package <directory>'

# should render the warning from the Markdown file
./codex-tools.ts cache sync --help | grep -F 'remove extra managed files'

# should preserve the same emphasis in the exported manual
./manual.ts cache sync | grep -F '**remove extra managed files**'

# should show the selected destination in the human preview
NO_COLOR=1 bun configured.ts doctor --repo-root ./plugin | grep -E '^  repo-root +"\./plugin"$'

# should warn about a live sync separately from its preview
bun configured.ts cache sync 2>&1 >/dev/null | grep -F 'warning: a live sync can remove extra managed files'

# should explain conflicting sources in JSON and exit with status 2
code=0
report="$(bun configured.ts install ./plugin --repo-root ./other --json)" || code=$?
test "$code" -eq 2
jq -e '.ok == false and .exitCode == 2 and (.steps | length == 2)' <<< "$report"

# should resolve the alias to its canonical command
./codex-tools.ts doctor --json | jq -e '.preview and .command == "status"'

# should let a local option override the environment after a global flag
CODEX_TOOLS_REPO_ROOT=./one ./codex-tools.ts --json cache sync --repo-root ./two --dry-run |
  jq -e '.values["repo-root"] == "./two" and .values["dry-run"]'

# should keep executable code out of the cached command definition
./manifest.ts | jq -e '.commands.cache.commands.sync | has("options") and (has("load") or has("run") | not)'

# should dispatch an alias from the generated manifest
./cached.ts <(./manifest.ts) doctor --json | jq -e '.preview and .command == "status"'

# should accept one config path and the extracted package
./codex-tools.ts cloud verify cloud.config.js --package ./pkg --json |
  jq -e '.values.config == "cloud.config.js" and .values.package == "./pkg"'
```
