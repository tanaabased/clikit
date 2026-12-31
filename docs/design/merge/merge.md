## Description

apply a local override without repeating the whole configuration. **later files win** when two files set the same value. keys that appear only in the first file survive.

## Options

### `--arrays`

`auto` matches objects by `id` and other values by index. choose a strategy for the _entire_ merge.

- `concat` appends entries from each file, including duplicates.
- `first` or `last` keeps one complete array.
- `replace` updates entries by index. a shorter array leaves the old tail in place.
- `merge` matches objects by `id`. use `merge:name` to match by `name` instead.
- `aoa` groups arrays when the first contains a single entry.

### `--input`

list paths in merge order or repeat `--input` for each file. either form replaces the **whole** inherited list. use flags for paths containing commas.

## Environment

### `DEBUG`

use `merge:cli` to trace file counts and the selected strategy. redirect stdout to save the result while keeping diagnostics visible.

## Examples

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
