import { describe } from '../input/definition.js';
import {
  routeIndex,
  select,
  type CommandManifest,
  type Catalog,
  type MultiCli,
} from '../runtime/routes.js';

// Compile once alongside the executable. A manifest contains no import targets or live values.
/** validate a command tree and index its routes and aliases for reuse. */
export function createManifest(cli: Catalog | MultiCli): CommandManifest {
  const manifest: CommandManifest = JSON.parse(JSON.stringify({ ...cli, schema: 1, routes: {} }));
  function visit(group: Pick<CommandManifest, 'commands'>, path: string[]) {
    manifest.routes[path.join(' ')] = routeIndex(group);
    describe(select(manifest, path));
    for (const [name, node] of Object.entries(group.commands)) {
      const child = [...path, name];
      if ('commands' in node) visit(node, child);
      else describe(select(manifest, child));
    }
  }
  visit(manifest, []);
  return manifest;
}
