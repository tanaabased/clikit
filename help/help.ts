import { stripVTControlCharacters as plain } from 'node:util';
import type { Definition, Block } from '../command.js';
import { describe, minimum, type Field } from '../input/definition.js';
import { fence, indent, markdownBlock, palette, renderBlock, type Display } from './terminal.js';
import { manualUsage, renderUsage } from './usage.js';

type Row = { label: string; summary: string; hint?: string; body: Block[] };
const code = (s: string) => '`' + s + '`';

function optionRow({ label, option, env, position }: Field): Row {
  const list = option.type === 'list';
  const fallback = list
    ? JSON.stringify(option.default)
    : option.type === 'boolean'
      ? option.default
        ? 'on'
        : 'off'
      : String(option.default);
  const visible = !list || option.default.length > 0;
  const facts = [option.description.replace(/\.$/, '') + '.'];
  if (visible) facts.push('defaults to ' + code(fallback) + '.');
  if (minimum(option)) facts.push('requires at least ' + minimum(option) + ' values.');
  if (env) facts.push('overrides ' + code(env) + '.');
  if (option.type === 'string' && option.choices)
    facts.push('choices: ' + option.choices.map(code).join(', ') + '.');
  if (option.type === 'number') {
    if (option.min !== undefined) facts.push('min: ' + option.min + '.');
    if (option.max !== undefined) facts.push('max: ' + option.max + '.');
  }
  const body: Block[] = [facts.join(' ')];
  if (option.help !== undefined) body.push(option.help);
  return {
    label,
    summary: option.description + (list && position !== 'only' ? ' (repeatable)' : ''),
    hint:
      visible && !(option.type === 'boolean' && !option.default)
        ? '[default: ' + fallback + ']'
        : undefined,
    body,
  };
}

function reference(cli: Definition) {
  const { debug, options, autoEnv } = describe(cli);
  const globals: Row[] = [];
  const env = new Map<string, Block[]>([
    ['FORCE_COLOR', ['set to `1` to enable color when redirected.']],
    ['NO_COLOR', ['set a nonempty value to disable styling, even with `FORCE_COLOR`.']],
  ]);
  const add = (label: string, summary: string, description: string) =>
    globals.push({ label, summary, body: [description] });
  if (autoEnv) {
    add(
      '--auto',
      'use defaults without prompting',
      'skip routine prompts. overrides ' + code(autoEnv) + '. defaults to off.',
    );
    for (const k of ['CI', 'NONINTERACTIVE']) env.set(k, ['enable to skip prompts.']);
  }
  if (debug) {
    add(
      '--debug',
      'send diagnostics to stderr',
      'use `--debug=false` to override ' +
        code(debug.env) +
        ' or select ' +
        code('--debug=' + debug.namespace) +
        '. defaults to off.',
    );
    env.set('DEBUG', ['select diagnostic namespaces when ' + code(debug.env) + ' is unset.']);
    env.set('RUNNER_DEBUG', [
      'set to `1` to enable diagnostics when no other debug setting applies.',
    ]);
  }
  add(
    '-h / --help',
    'show quick / full help',
    'use `-h` for quick usage or `--help` for the full reference.',
  );
  if (cli.command.json)
    add('--json', 'print JSON', 'write one JSON value to stdout. defaults to off.');
  add('-V, --version', 'show the version', 'print the version and exit.');
  for (const [key, value] of Object.entries(cli.command.environment ?? {}))
    env.set(key, [...(env.get(key) ?? []), value]);
  const environment = [...env].sort(([a], [b]) => a.localeCompare(b));
  return {
    args: options.filter((o) => o.position === 'only').map(optionRow),
    local: options.filter((o) => o.position !== 'only').map(optionRow),
    globals,
    environment,
  };
}

export function renderHelp(
  cli: Definition,
  view: 'quick' | 'full' = 'quick',
  settings: Display = {},
) {
  const display = { ...settings, theme: settings.theme ?? cli.theme };
  const style = palette(display);
  const { command } = cli;
  if (view === 'full' && command.fullHelp !== undefined)
    return renderBlock(command.fullHelp, display);
  if (view === 'full') return fullReference(cli, display);
  const { args, local, globals } = reference(cli);
  const width = Math.max(...[...args, ...local, ...globals].map((r) => r.label.length)) + 3;
  const table = (rows: Row[]) =>
    rows
      .map(
        (r) =>
          '  ' +
          style.bold(r.label) +
          ' '.repeat(width - r.label.length) +
          r.summary +
          (r.hint ? ' ' + style.dim(r.hint) : ''),
      )
      .join('\n');
  return [
    renderUsage(cli, 'quick', display),
    args.length ? style.action('ARGUMENTS:') + '\n' + table(args) : '',
    style.action('OPTIONS:') + '\n' + [table(local), table(globals)].filter(Boolean).join('\n\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

// Use the same group order, option facts and examples for the terminal and manual.
export function fullReference(cli: Definition, display?: Display) {
  const { command } = cli;
  const { args, local, globals, environment } = reference(cli);
  const style = palette(display ?? {});
  const heading = (label: string) =>
    display ? style.action(label.toUpperCase() + ':') : '## ' + label;
  const title = (text: string, identifier = true) =>
    display ? indent(style.bold(text)) : '### ' + (identifier ? code(text) : text);
  const body = (value: Block) =>
    display
      ? indent(renderBlock(value, { ...display, width: (display.width ?? 80) - 2 }))
      : markdownBlock(value);
  const parts = display
    ? [renderUsage(cli, 'full', display)]
    : ['# ' + code(cli.name), heading('Usage'), manualUsage(cli)];
  parts.push(heading('Description'), body(command.description));
  for (const group of [args, local, globals]) {
    if (group === args && args.length) parts.push(heading('Arguments'));
    if (group === local) parts.push(heading('Options'));
    for (const row of group) parts.push(title(row.label), ...row.body.map(body));
  }
  parts.push(heading('Environment'));
  for (const [key, values] of environment) parts.push(title(key), ...values.map(body));
  if (command.examples?.length) {
    parts.push(heading('Examples'));
    for (const example of command.examples) {
      if (example.name) parts.push(title(example.name, false));
      if (example.description !== undefined) parts.push(body(example.description));
      const comment = '# should ' + example.outcome;
      parts.push(
        display
          ? indent(style.dim(comment) + '\n' + example.command)
          : fence(comment + '\n' + example.command, 'sh'),
      );
    }
  }
  if (command.notes?.length) {
    parts.push(heading('Notes'));
    for (const note of command.notes) {
      const text = display
        ? renderBlock(note, { ...display, width: (display.width ?? 80) - 4 })
        : markdownBlock(note);
      parts.push((display ? '  • ' : '- ') + indent(text, display ? 4 : 2).slice(display ? 4 : 2));
    }
  }
  const output = parts.join('\n\n');
  return display?.color ? output : plain(output);
}
