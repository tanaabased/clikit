<!--
model-template: leia-example.md.mtpl.txt
model-template-partials: []
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Override a merge for one run

Merge two JSON files with each launcher. Keep the service name, take the local port and choose whether to keep both sets of tags.

Run the examples from this directory with Bun, Bash, PowerShell 7 and jq. The [Bun launcher](merge.ts) runs the [command definition](cli.ts). [Bash](merge.sh) and [PowerShell](merge.ps1) parse their own arguments and call Bun for the [merge operation](engine.ts). Use `-h` for quick usage and `--help` (`-Help` in PowerShell) for the complete reference.

To run the commands shown in the Bun help, define `merge() { ./merge.ts "$@"; }` in your current Bash session.

## Testing

```bash
# should merge the service and update the web worker by id
./merge.ts base.json local.json | jq -e '.service == {"name":"atlas","port":8080} and .workers[0] == {"id":"web","replicas":2,"debug":true}'

# should use inherited paths and update tags by index
MERGE_INPUT='base.json, local.json' ./merge.sh | jq -e '.tags == ["local","api"]'

# should replace both inherited inputs and the array strategy in Bun
MERGE_INPUT=missing.json MERGE_ARRAYS=first ./merge.ts -i base.json -i local.json -a concat | jq -e '.tags == ["stable","api","local"]'

# should replace both inherited inputs and the array strategy in Bash
MERGE_INPUT=missing.json MERGE_ARRAYS=first ./merge.sh base.json local.json --arrays concat | jq -e '.tags == ["stable","api","local"]'

# should replace both inherited inputs and the array strategy in PowerShell
MERGE_INPUT=missing.json MERGE_ARRAYS=first pwsh -NoProfile -Command './merge.ps1 -Source base.json,local.json -Arrays concat' | jq -e '.tags == ["stable","api","local"]'

# should turn inherited compact output off in Bash
MERGE_COMPACT=1 ./merge.sh base.json local.json --compact=false | grep -Fx '  "service": {'

# should turn inherited compact output off in PowerShell
MERGE_COMPACT=1 pwsh -NoProfile -Command './merge.ps1 base.json local.json -Compact:$false' | grep -Fx '  "service": {'

# should show the positional invocation first without repeating the command name
NO_COLOR=1 ./merge.ts -h | grep -Fx '  merge [options] <file> <file>...'

# should explain inherited paths in every full reference
./merge.ts --help | grep -F MERGE_INPUT
./merge.sh --help | grep -F MERGE_INPUT
pwsh -NoProfile -File ./merge.ps1 -Help | grep -F MERGE_INPUT

# should keep diagnostics separate from the merged document
./merge.ts --debug base.json base.json | jq -e '.service.port == 3000'

# should reject mixing positional files with named sources
if ./merge.ts base.json --input local.json; then exit 1; fi

# should reject missing files and show the root usage in all three launchers
if message=$(./merge.ts 2>&1); then exit 1; fi
grep -F 'try merge -h' <<< "$message"
if message=$(./merge.sh 2>&1); then exit 1; fi
grep -F 'try ./merge.sh -h' <<< "$message"
if message=$(pwsh -NoProfile -File ./merge.ps1 2>&1); then exit 1; fi
grep -F 'try ./merge.ps1 -h' <<< "$message"
```
