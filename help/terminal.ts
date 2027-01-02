import { stripVTControlCharacters as plain } from 'node:util';
import { Ansis } from 'ansis';
import { marked, type Token, type Tokens } from 'marked';
import wrap from 'wrap-ansi';
import type { Block, Theme } from '../command.js';

export type Display = { theme?: Partial<Theme>; color?: boolean; width?: number };

export function palette({ theme, color = false }: Display) {
  const ansi = new Ansis(color ? 3 : 0);
  function paint(value: Theme[keyof Theme]) {
    if (value === 'red' || value === 'green' || value === 'yellow') return ansi[value];
    if (!/^#[a-f0-9]{6}$/i.test(value)) throw new Error('invalid theme color: ' + value);
    return ansi.hex(value);
  }
  return {
    bold: ansi.bold,
    dim: ansi.dim,
    italic: ansi.italic,
    action: paint(theme?.primary ?? '#00c88a'),
    target: paint(theme?.secondary ?? '#db2777'),
    success: paint(theme?.success ?? 'green'),
    warning: paint(theme?.warning ?? 'yellow'),
    error: paint(theme?.error ?? 'red'),
  };
}

export function indent(text: string, spaces = 2) {
  return text
    .split('\n')
    .map((line) => (line ? ' '.repeat(spaces) + line : ''))
    .join('\n');
}

/** wrap Markdown for a terminal with optional ANSI styling. */
export function renderTerminal(markdown: string, display: Display = {}) {
  const style = palette(display);
  const width = Math.max(12, display.width ?? 80);
  function inline(tokens: Token[]): string {
    return tokens
      .map((token) => {
        switch (token.type) {
          case 'codespan':
            return style.dim(token.text);
          case 'strong':
            return style.bold(inline(token.tokens ?? []));
          case 'em':
            return style.italic(inline(token.tokens ?? []));
          case 'link':
            return inline(token.tokens ?? []) + ' (' + token.href + ')';
          case 'br':
            return '\n';
          case 'escape':
            return token.text;
          case 'text':
            return token.tokens ? inline(token.tokens ?? []) : token.text.replace(/\n/g, ' ');
          default:
            return token.raw;
        }
      })
      .join('');
  }
  function blocks(tokens: Token[], cols: number): string {
    return tokens
      .map((token) => {
        switch (token.type) {
          case 'space':
            return '';
          case 'heading': {
            const title = plain(inline(token.tokens ?? []));
            return token.depth === 2 ? style.action(title.toUpperCase() + ':') : style.bold(title);
          }
          case 'code':
            return token.text
              .split('\n')
              .map((line: string) => (line.startsWith('# ') ? style.dim(line) : line))
              .join('\n');
          case 'paragraph':
          case 'text':
            return wrap(token.tokens ? inline(token.tokens ?? []) : token.text, cols);
          case 'list':
            return token.items
              .map((item: Tokens.ListItem, i: number) => {
                const label = token.ordered ? String(Number(token.start) + i) + '. ' : '• ';
                return (
                  label +
                  indent(
                    blocks(item.tokens ?? [], Math.max(10, cols - label.length)),
                    label.length,
                  ).trimStart()
                );
              })
              .join('\n\n');
          default:
            return token.raw.trimEnd();
        }
      })
      .filter(Boolean)
      .join('\n\n');
  }
  return blocks(marked.lexer(plain(markdown)), width);
}

export function renderBlock(value: Block, display: Display) {
  return typeof value === 'string'
    ? renderTerminal(value, display)
    : display.color
      ? value.literal
      : plain(value.literal);
}

export function fence(value: string, language = 'text') {
  const delimiter = '`'.repeat(
    Math.max(3, ...[...value.matchAll(/`+/g)].map((m) => m[0].length + 1)),
  );
  return delimiter + language + '\n' + plain(value) + '\n' + delimiter;
}

export function markdownBlock(value: Block) {
  return typeof value === 'string' ? plain(value) : fence(value.literal);
}
