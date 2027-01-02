<!--
model-template: leia-example.md.mtpl.txt
model-template-partials: []
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Count unique items

Compare the [Bun command](../items.ts) with the Bash and PowerShell scripts that ship in the package. Start with a list of items and choose whether to count duplicates.

Run `bun run build` from the repository root first. Then run the commands below from this directory with Bun, Bash, PowerShell 7 and jq.

## Testing

```bash
# should keep duplicates on request in Bun
TANAAB_ITEM='one, two,one' bun ../items.ts --force --json | jq -e '. == {"count":3}'

# should override inherited force in Bash
TANAAB_ITEM='one, two,one' TANAAB_FORCE=1 ../../dist/starters/items.sh --force=false --json | jq -e '. == {"count":2}'

# should replace the inherited list with a native PowerShell array
TANAAB_ITEM=three pwsh -NoProfile -Command '../../dist/starters/items.ps1 -Item one,two,one -Json' | jq -e '. == {"count":2}'

# should honor inherited JSON and padded switches with debugging enabled
export TANAAB_ITEM=one,one TANAAB_JSON=1 TANAAB_FORCE=' yes ' TANAAB_DEBUG=1
bun ../items.ts | jq -e '. == {"count":2}'
../../dist/starters/items.sh | jq -e '. == {"count":2}'
pwsh -NoProfile -File ../../dist/starters/items.ps1 | jq -e '. == {"count":2}'

# should let callers restore text output for one invocation
export TANAAB_JSON=1 TANAAB_ITEM=one NO_COLOR=1
bun ../items.ts --json=false | grep -Fx 'collected 1'
../../dist/starters/items.sh --json=false | grep -Fx 'collected 1'
pwsh -NoProfile -File ../../dist/starters/items.ps1 '-Json:$false' | grep -Fx 'collected 1'
```
