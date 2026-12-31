import { select, type Source } from '../runtime/routes.js';
import { fullReference } from './help.js';
import { markdownBlock } from './terminal.js';

export function renderMarkdown(root: Source, path?: readonly string[]): string {
  const cli = select(root, path);
  const { fullHelp } = cli.command;
  const text = fullHelp === undefined ? fullReference(cli) : markdownBlock(fullHelp);
  return text.endsWith('\n') ? text : text + '\n';
}
