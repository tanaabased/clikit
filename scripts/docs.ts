import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import ts from 'typescript';

import { exports as entries, name } from '../package.json';

const file = 'docs/api.md';
const original = readFileSync(file, 'utf8');
const modules = Object.entries(entries).map(([key, entry]) => ({
  name: name + key.slice(1),
  path: entry.types.replace('./dist/', '').replace(/\.d\.ts$/, '.ts'),
}));
const program = ts.createProgram(
  modules.map((m) => m.path),
  {
    module: ts.ModuleKind.NodeNext,
    types: [],
  },
);
const checker = program.getTypeChecker();

// Keep the reference in reading order. The compiler resolves re-exports to their original JSDoc.
const sections = original.split(/^## /m);
const tables = modules.map((mod) => {
  const source = program.getSourceFile(mod.path);
  const symbol = source && checker.getSymbolAtLocation(source);
  if (!symbol) throw new Error('Missing entrypoint ' + mod.path);
  const section = sections.find((section) => section.startsWith('`' + mod.name + '`\n'));
  if (!section) throw new Error('Missing API section for ' + mod.name);
  const exports = new Map(checker.getExportsOfModule(symbol).map((item) => [item.name, item]));
  const rows = ['| `' + mod.name + '` | Kind | Purpose |', '| --- | --- | --- |'];
  for (const [, key] of section.matchAll(/^### `(\w+)`$/gm)) {
    const item = exports.get(key!);
    if (!item) throw new Error('Unknown or duplicate export ' + mod.name + ' ' + key);
    exports.delete(item.name);
    const target = item.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(item) : item;
    const summary = ts
      .displayPartsToString(target.getDocumentationComment(checker))
      .trim()
      .split('\n')[0];
    if (!summary) throw new Error('Missing JSDoc for ' + item.name);
    const kind =
      target.flags & ts.SymbolFlags.Function
        ? 'Function'
        : target.flags & ts.SymbolFlags.Value
          ? 'Object'
          : 'Type';
    const label = '[`' + item.name + '`](#' + item.name.toLowerCase() + ')';
    rows.push([label, kind, summary[0]!.toUpperCase() + summary.slice(1)].join(' | '));
  }
  if (exports.size)
    throw new Error(
      'Undocumented exports from ' + mod.name + ' — ' + [...exports.keys()].join(', '),
    );
  return rows.join('\n');
});

const start = '<!-- Generated from JSDoc by bun run docs. -->';
const end = '<!-- /generated -->';
const from = original.indexOf(start);
const to = original.indexOf(end);
if (from < 0 || to < from) throw new Error('Missing API index markers.');
const index = await format(tables.join('\n\n'), { ...(await resolveConfig(file)), filepath: file });
const updated = original.slice(0, from + start.length) + '\n\n' + index + '\n' + original.slice(to);
if (process.argv.includes('--check')) {
  if (original !== updated) throw new Error('The API index is stale. Run bun run docs.');
} else {
  writeFileSync(file, updated);
}
