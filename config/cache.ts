import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { CommandManifest, Catalog } from '../runtime/routes.js';
import type { CommandProvider, Settings } from './types.js';
import { createManifest } from '../help/manifest.js';

export interface Entry {
  id: string;
  revision?: string;
  catalog: Pick<CommandManifest, 'commands' | 'routes'>;
}

function hash(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

function current(file: string) {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

function decode(raw: string | undefined, ids: readonly string[]): Entry[] | undefined {
  if (!raw) return;
  try {
    const { entries, checksum } = JSON.parse(raw) as { entries: Entry[]; checksum: string };
    if (hash(JSON.stringify(entries)) !== checksum) return;
    if (
      Array.isArray(entries) &&
      entries.length === ids.length &&
      entries.every((e, i) => e.id === ids[i] && e.catalog.routes[''] && e.catalog.commands)
    )
      return entries;
  } catch {
    // A partial or obsolete file is a cold start.
  }
}

function publish(file: string, previous: string | undefined, entries: Entry[]) {
  const payload = JSON.stringify(entries);
  const next = JSON.stringify({ checksum: hash(payload), entries });
  if (next === previous) return;
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + randomUUID() + '.tmp';
  const lock = file + '.lock';
  try {
    writeFileSync(temp, next, { mode: 0o600, flag: 'wx' });
    try {
      writeFileSync(lock, '', { mode: 0o600, flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return;
      throw error;
    }
    try {
      // A slower invocation must never overwrite a newer generation.
      if (current(file) === previous) renameSync(temp, file);
    } finally {
      rmSync(lock, { force: true });
    }
  } finally {
    rmSync(temp, { force: true });
  }
}

export async function catalog(
  settings: Settings,
  providers: Map<string, CommandProvider>,
  scope: string,
  { globals, configuration }: Pick<Catalog, 'globals' | 'configuration'>,
) {
  const { commandSources: ids, name, version, cache, cacheRoot } = settings;
  // The same provider must be revalidated when the launcher reserves new flags.
  const flags = [Object.keys(globals ?? {}), Object.keys(configuration ?? {})];
  const file = join(
    cacheRoot,
    hash(JSON.stringify([1, name, version, scope, ids, flags])) + '.json',
  );
  const active = cache && ids.length > 0;
  for (const id of ids) if (!providers.has(id)) throw new Error('unknown command provider: ' + id);
  async function discover(before?: Entry[]) {
    return Promise.all(
      ids.map(async (id, i) => {
        const provider = providers.get(id)!;
        const revision = await provider.revision?.();
        if (revision !== undefined && typeof revision !== 'string')
          throw new Error('expected a revision string for ' + id);
        const prior = before?.[i];
        if (prior && revision !== undefined && prior.revision === revision) return prior;
        const commands = await provider.discover();
        if (!Object.keys(commands).length)
          return { id, revision, catalog: { commands: {}, routes: { '': {} } } };
        const manifest = createManifest({
          globals,
          configuration,
          envPrefix: settings.envPrefix,
          name,
          commands,
          debug: settings.debug,
          json: settings.json,
          auto: settings.auto,
        });
        return { id, revision, catalog: { commands: manifest.commands, routes: manifest.routes } };
      }),
    );
  }
  let previous: string | undefined;
  let unavailable: unknown;
  if (active) {
    try {
      previous = current(file);
    } catch (error) {
      unavailable = error;
    }
  }
  const hit = decode(previous, ids);
  const entries = hit ?? (await discover());
  return {
    entries,
    async finish(validate: (entries: Entry[]) => void) {
      if (!active) return;
      if (unavailable) throw unavailable;
      const next = await discover(entries);
      if (hit && next.every((item, i) => item === entries[i])) return;
      validate(next);
      publish(file, previous, next);
    },
  };
}
