export function namespace(root: string, path: readonly string[] = []) {
  return [root, ...path].join(':').toLowerCase();
}
