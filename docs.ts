import type { Command } from './command.js';
import { reference } from './help.js';

export function renderMarkdown(command: Command): string {
  const { rows, environment, usage } = reference(command);
  const block = (lines: string[], language = 'sh') =>
    '```' + language + '\n' + lines.join('\n') + '\n```';
  const entry = (label: string, detail: string) => '### `' + label + '`\n\n' + detail;
  const parts = [
    '# `' + command.name + '`',
    '## Usage',
    block(usage, 'text'),
    '## Description',
    command.description,
    '## Options',
    ...rows.map((row) => entry(row.label, row.full)),
    '## Environment',
    ...environment.map(([key, info]) => entry(key, info)),
  ];
  if (command.examples?.length)
    parts.push(
      '## Examples',
      ...command.examples.map((ex) => block(['# should ' + ex.outcome, ex.command])),
    );
  return parts.join('\n\n') + '\n';
}
