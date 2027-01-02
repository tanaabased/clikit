import { readFileSync } from 'node:fs';
import { merge, type ArrayMergeStrategy } from '@tanaab/merge';

export function combine(
  paths: readonly string[],
  strategy: string,
  compact: boolean,
  warn: (message: string) => void,
) {
  if (paths.length < 2) throw Error('provide at least two JSON files');
  if (new Set(paths).size < paths.length)
    warn('a file appears more than once. repeated inputs are merged in order.');
  if (!/^(auto|aoa|concat|first|last|replace|merge(:[\w.-]+)?)$/.test(strategy))
    throw Error('unknown array strategy');
  const [target, ...sources] = paths.map((file) => {
    let data;
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      throw Error(`cannot read ${file} as JSON`);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw Error(`expected an object in ${file}`);
    return data as Record<string, unknown>;
  });
  const output = merge(
    target!,
    sources,
    strategy === 'auto' ? undefined : (strategy as ArrayMergeStrategy),
  );
  return JSON.stringify(output, null, compact ? 0 : 2);
}
