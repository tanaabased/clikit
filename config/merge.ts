import type { Data } from './types.js';

export function record(value: unknown): value is Data {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function safeKey(key: string) {
  if (['__proto__', 'constructor', 'prototype'].includes(key))
    throw new Error('invalid setting: ' + key);
}

// Apply lower priority layers first. Never mutate a caller's objects or arrays.
export async function mergeFields(
  layers: { label: string; data: Data }[],
  keyed: readonly string[],
) {
  const origins = new Map<string, string>();
  async function overlay(
    base: unknown,
    next: unknown,
    path: string,
    label: string,
  ): Promise<unknown> {
    // Replacing a branch invalidates the provenance of all its former children.
    if (
      (record(base) && !record(next)) ||
      (Array.isArray(base) && !(Array.isArray(next) && keyed.includes(path)))
    ) {
      for (const key of origins.keys()) if (key.startsWith(path + '.')) origins.delete(key);
    }
    origins.set(path, label);
    if (record(next)) {
      const out: Data = record(base) ? base : {};
      for (const [field, value] of Object.entries(next)) {
        safeKey(field);
        if (value !== undefined)
          out[field] = await overlay(out[field], value, path ? path + '.' + field : field, label);
      }
      return out;
    }
    if (!Array.isArray(next)) return next;
    if (!keyed.includes(path)) return structuredClone(next);
    const previous: unknown[] = Array.isArray(base) ? base : [];
    // Pair IDs only. Merge the actual fields here to keep nested list policies and origins.
    function entries(values: unknown[], side: string) {
      const seen = new Set<string>();
      return values.map((value, i) => {
        const id = record(value) ? value.id : undefined;
        if (typeof id !== 'string' && !Number.isFinite(id))
          throw new Error(path + ' requires an id on every record');
        const key = typeof id + ':' + id;
        if (seen.has(key)) throw new Error(path + ' has duplicate id ' + id);
        seen.add(key);
        return { id: key, [side]: i };
      });
    }
    const { mergeArrays } = await import('@tanaab/merge');
    const pairs = mergeArrays(entries(previous, 'before'), entries(next, 'after'), 'merge:id');
    const result: unknown[] = [];
    for (const pair of pairs) {
      const before = previous[Number(pair.before)];
      result.push(
        pair.after === undefined
          ? before
          : await overlay(before, next[Number(pair.after)], path + '.' + result.length, label),
      );
    }
    return result;
  }
  let data: Data = {};
  for (const { label, data: values } of layers.toReversed()) {
    try {
      data = (await overlay(data, values, '', label)) as Data;
    } catch (error) {
      throw new Error(label + ': ' + (error as Error).message, { cause: error });
    }
  }
  return { data, origin: (field: string) => origins.get(field) };
}

export function freeze<T>(value: T): Readonly<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
}
