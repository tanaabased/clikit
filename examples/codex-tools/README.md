<!--
model-template: leia-example.md.mtpl.txt
model-template-partials: []
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Preview a Codex Tools command

Explore the command tree from [Codex Tools](https://github.com/tanaabased/codex-tools) without touching an installation. Every operation stops at a [plan](plan.ts). Run these examples from this directory with Bash, Bun and jq.

The [configured launcher](configured.ts) adds Cloud from a [provider](sources.ts). It looks for `config.yaml` and `config.json` in the checkout’s ignored `.temp/codex-tools/` directory and stores discovery metadata under `catalog/`. Pass `--config preview.yaml` to load the [YAML fixture](preview.yaml). Use `--no-cache` to skip cache reads and writes. The [offline profile](offline.json) disables Cloud.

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

# should show identical Cloud help on a refresh and a warm start
bun configured.ts --refresh-cache cloud verify --help | diff - <(bun codex-tools.ts cloud verify --help)
bun configured.ts cloud verify --help | diff - <(bun codex-tools.ts cloud verify --help)

# should keep the CLI settings file separate from the positional Cloud config
bun configured.ts --config preview.yaml cloud verify build.yaml --package ./pkg --json |
  jq -e '.command == "cloud verify" and .values.config == "build.yaml"'

# should render the same Markdown from the discovered command
bun configured-manual.ts cloud verify | diff - <(bun manual.ts cloud verify)

# should list the alias alongside its command
./codex-tools.ts | grep -F 'status, doctor'

# should show only the next command level
./codex-tools.ts cloud | grep -F 'verify skills in an extracted release'

# should show the optional config and required directory
./codex-tools.ts cloud verify -h | grep -F 'cloud verify [<config>] --package <directory>'

# should render the warning from the Markdown file
./codex-tools.ts cache sync --help | grep -F 'remove extra managed files'

# should preserve the same emphasis in the exported manual
./manual.ts cache sync | grep -F '**remove extra managed files**'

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
