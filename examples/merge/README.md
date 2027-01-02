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

# should keep duplicate warnings and debug messages out of the JSON in every launcher
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
check_merge() {
  NO_COLOR=1 "$@" base.json base.json 2>"$log" | jq -se 'length == 1 and .[0].service.port == 3000'
  grep -F 'debug merge: files=2' "$log"
  grep -F 'warning: a file appears more than once' "$log"
}
check_merge ./merge.ts --debug
check_merge ./merge.sh --debug
check_merge pwsh -NoProfile -File ./merge.ps1 -Debug

# should reject mixing positional files with named sources
check_mixed() {
  code=0
  message=$(NO_COLOR=1 "$@" 2>&1 >/dev/null) || code=$?
  test "$code" -eq 1
  grep -F 'error: use either' <<< "$message"
}
check_mixed ./merge.ts base.json --input local.json
check_mixed ./merge.sh base.json --input local.json
check_mixed pwsh -NoProfile -File ./merge.ps1 base.json -Source local.json

# should reject missing files and show the root usage in all three launchers
check_missing() {
  hint="$1"
  shift
  code=0
  message=$(NO_COLOR=1 "$@" 2>&1 >/dev/null) || code=$?
  test "$code" -eq 1
  grep -F "$hint" <<< "$message"
}
check_missing 'try merge -h' ./merge.ts
check_missing 'try ./merge.sh -h' ./merge.sh
check_missing 'try ./merge.ps1 -h' pwsh -NoProfile -File ./merge.ps1
```
