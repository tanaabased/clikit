import assert from 'node:assert/strict';
import { stripVTControlCharacters as plain } from 'node:util';

import { renderMarkdown } from '../docs.js';
import { cli as merge } from '../examples/merge/cli.js';
import manual from '../examples/merge/full-help.md' with { type: 'text' };
import { renderHelp, renderUsage, renderTerminal } from '../index.js';

describe('help', () => {
  it('should bold primary names, dim parenthesized aliases and align on visible width', () => {
    const cli = {
      name: 'tools',
      commands: {
        status: { description: 'show status', aliases: ['doctor', 'inspect'], options: {} },
        list: { description: 'show items', options: {} },
      },
    };
    for (const view of ['quick', 'full'] as const) {
      const color = renderHelp(cli, view, { color: true });
      assert.ok(
        color.includes('\x1b[1mstatus\x1b[22m \x1b[2m(doctor)\x1b[22m \x1b[2m(inspect)\x1b[22m'),
      );
      assert.equal(plain(color), renderHelp(cli, view));
    }
    const lines = renderHelp(cli)
      .split('\n')
      .filter((line) => line.includes('show status') || line.includes('show items'));
    assert.equal(lines.length, 2);
    assert.equal(lines[0]!.indexOf('show'), lines[1]!.indexOf('show'));
    assert.ok(renderMarkdown(cli).includes('### `status` (`doctor`) (`inspect`)'));
  });
  it('should show an argument without inventing a flag for it', () => {
    const cli = {
      name: 'read',
      command: {
        description: 'read files',
        options: {
          source: {
            type: 'list',
            positional: 'only',
            minItems: 1,
            metavar: 'path',
            default: [],
            description: 'input paths',
          },
        },
      },
    } as const;
    assert.equal(renderUsage(cli, 'quick'), 'USAGE:\n  read [options] <path>...');
    for (const view of [renderHelp(cli), renderHelp(cli, 'full'), renderMarkdown(cli)]) {
      assert.match(view, /arguments/i);
      assert.doesNotMatch(view, /--source/);
    }
  });
  it('should show the minimum list size in forms, help and the manual', () => {
    const list = (minItems: number) =>
      ({
        name: 'join',
        command: {
          description: 'join files',
          options: { input: { type: 'list', description: 'input', default: [], minItems } },
          forms: [{ required: ['input'], optional: [], outcome: 'join files' }],
        },
      }) as const;
    const cli = list(2);
    for (const text of [renderUsage(cli), renderHelp(cli, 'full'), renderMarkdown(cli)])
      assert.match(text, /--input <value> --input <value>\.\.\./);
    assert.match(renderHelp(list(1), 'full'), /at least 1 value\./);
  });

  it('should separate flags for distinct operations and use the preferred form first', () => {
    const cli = {
      name: 'inspect',
      command: {
        description: 'inspect',
        options: {
          file: { type: 'string', default: '', description: 'local path' },
          url: { type: 'string', default: '', description: 'remote source' },
          timeout: { type: 'number', default: 3, description: 'seconds' },
        },
        forms: [
          { required: ['file'], optional: [], outcome: 'inspect a file' },
          { required: ['url'], optional: ['timeout'], outcome: 'inspect a URL' },
        ],
      },
    } as const;
    assert.equal(renderUsage(cli, 'quick'), 'USAGE:\n  inspect [options] --file <string>');
    const full = renderUsage(cli, 'full');
    const [local, remote] = full.split('# should inspect a URL');
    assert.doesNotMatch(local!, /--timeout|--url/);
    assert(remote!.includes('--url <string>\n    [--timeout <number>]'));
  });
  it('should preserve authored Markdown for manual export and style it only for a terminal', () => {
    const prose = '**later** _wins_ with `--compact`';
    const colored = renderTerminal(prose, { color: true });
    assert(colored.includes('\x1b[1mlater'));
    assert(colored.includes('\x1b[3mwins'));
    assert(colored.includes('\x1b[2m--compact'));
    assert.equal(plain(colored), renderTerminal(prose));
    const cli = { ...merge, command: { ...merge.command, fullHelp: manual } };
    assert.equal(renderMarkdown(cli), manual);
    assert.match(renderHelp(cli, 'full'), /WHAT CHANGES\?:/);
    assert.equal(renderHelp(cli), renderHelp(merge));
    assert(renderMarkdown(merge).includes('`concat` appends'));
  });
});
