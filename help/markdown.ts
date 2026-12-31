import type { Definition } from '../command.js';
import { fullReference } from './help.js';
import { markdownBlock } from './terminal.js';

export function renderMarkdown(cli: Definition): string {
  const { fullHelp } = cli.command;
  const text = fullHelp === undefined ? fullReference(cli) : markdownBlock(fullHelp);
  return text.endsWith('\n') ? text : text + '\n';
}
