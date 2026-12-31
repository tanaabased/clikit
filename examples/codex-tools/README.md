<!--
model-template: leia-example.md.mtpl.txt
model-template-partials: []
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Preview a Codex Tools command

Explore the command tree from [Codex Tools](https://github.com/tanaabased/codex-tools) without touching an installation. Every operation stops at a [plan](plan.ts). Run these examples from this directory with Bash, Bun and jq.

## Testing

```bash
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
