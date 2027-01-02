## Usage

```text
merge <file> <file>... [options]
merge --input <file> --input <file>... [options]
```

## What changes?

**later files win** when two files set the same value. keys that appear only in the first file survive.

### `--arrays <mode>`

use `auto` to match objects by `id`, `concat` to keep both lists or `last` to replace an array completely.

### `--compact`

print one line of JSON. use `--compact=false` to restore indentation.

## Try it

start with a service named `atlas` on port `3000`. the local file changes the port and supplies its own tags.

```sh
# should keep atlas and switch to port 8080
merge base.json local.json

# should keep the tags stable, api and local in order
merge base.json local.json --arrays concat
```

to reuse the same inputs across runs, set `MERGE_INPUT`. override an inherited switch for a single invocation.

```sh
# should print indented JSON even with compact output enabled
MERGE_INPUT=base.json,local.json MERGE_COMPACT=1 merge --compact=false
```

## Notes

- **write to a new file.** redirecting output to an input path truncates it before the command reads it.
- use `last` to replace an array completely, even with an empty array.
