<!--
model-template: leia-example.md.mtpl.txt
model-template-partials: []
model-template-instructions: https://github.com/tanaabased/canon/blob/main/skills/render-model-template/SKILL.md#workflow
-->

# Preview a local address

Choose a hostname and port to preview a URL without opening a socket. Use `--auto` to skip the hostname prompt in a terminal.

Run the commands below from this directory with Bun and jq.

## Testing

```bash
# should start at the declared address
test "$(env -u ENDPOINT_HOST -u PORT ./endpoint.ts --auto)" = 'http://localhost:3000'

# should use the environment for both settings
test "$(ENDPOINT_HOST=dev.local PORT=4100 ./endpoint.ts)" = 'http://dev.local:4100'

# should keep an explicit zero in the JSON result
ENDPOINT_HOST=dev.local PORT=4100 ./endpoint.ts --port 0 --json | jq -e '. == {"host":"dev.local","port":0}'

# should show the declared default even when the environment overrides it
PORT=4100 ./endpoint.ts -h | grep -F '[default: 3000]'
```
