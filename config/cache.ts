import { createHash, randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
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

// Publish a nonempty directory atomically. A lost race can only remove the
// observed owner's token, never a new writer's nonempty lock.
function release(lock: string, owner?: string) {
  if (owner) rmSync(join(lock, owner), { force: true });
  try {
    rmdirSync(lock);
  } catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes((error as NodeJS.ErrnoException).code ?? ''))
      throw error;
  }
}

function acquire(lock: string, candidate: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      renameSync(candidate, lock);
      return true;
    } catch (error) {
      if (
        !['ENOTEMPTY', 'EEXIST', 'EPERM', 'EACCES'].includes(
          (error as NodeJS.ErrnoException).code ?? '',
        )
      )
        throw error;
    }
    let owner;
    try {
      [owner] = readdirSync(lock);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    if (owner) {
      const pid = Number(owner.split('.')[0]);
      if (!Number.isSafeInteger(pid) || pid <= 0) return false;
      try {
        process.kill(pid, 0);
        return false;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') return false;
      }
    }
    release(lock, owner);
  }
  return false;
}

function publish(file: string, previous: string | undefined, entries: Entry[]) {
  const payload = JSON.stringify(entries);
  const next = JSON.stringify({ checksum: hash(payload), entries });
  if (next === previous) return;
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const owner = process.pid + '.' + randomUUID();
  const temp = file + '.' + owner + '.tmp';
  const candidate = temp + '.lock';
  const lock = file + '.lockdir';
  try {
    writeFileSync(temp, next, { mode: 0o600, flag: 'wx' });
    mkdirSync(candidate, { mode: 0o700 });
    writeFileSync(join(candidate, owner), '', { mode: 0o600, flag: 'wx' });
    if (!acquire(lock, candidate)) return;
    try {
      if (current(file) === previous) renameSync(temp, file);
    } finally {
      release(lock, owner);
    }
  } finally {
    rmSync(temp, { force: true });
    rmSync(candidate, { recursive: true, force: true });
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
