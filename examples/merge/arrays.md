`auto` matches objects by `id` and other values by index. choose a strategy for the _entire_ merge.

- `concat` appends entries from each file, including duplicates.
- `first` or `last` keeps one complete array.
- `replace` updates entries by index. a shorter array leaves the old tail in place.
- `merge` matches objects by `id`. use `merge:name` to match by `name` instead.
- `aoa` groups arrays when the first contains a single entry.
