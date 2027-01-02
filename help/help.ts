import { stripVTControlCharacters as plain } from 'node:util';
import { select, type Source } from '../runtime/routes.js';
import type { Definition, Block } from '../command.js';
import { describe, minimum, type Field } from '../input/definition.js';
import { fence, indent, markdownBlock, palette, renderBlock, type Display } from './terminal.js';
import { manualUsage, renderUsage } from './usage.js';

type Row = {
  label: string;
  aliases?: readonly string[];
  summary: string;
  hint?: string;
  body: Block[];
};
const code = (s: string) => '`' + s + '`';

function aliasLabel(row: Row, format: (s: string) => string) {
  return (row.aliases ?? []).map((alias) => ' ' + format('(' + alias + ')')).join('');
}

function optionRow({ label, option, env, position }: Field): Row {
  const list = option.type === 'list';
  const fallback = list
    ? JSON.stringify(option.default)
    : option.type === 'boolean'
      ? option.default
        ? 'on'
        : 'off'
      : String(option.default);
  const visible = option.default !== undefined && (!list || option.default.length > 0);
  const facts = [option.description.replace(/\.$/, '') + '.'];
  if (visible) facts.push('defaults to ' + code(fallback) + '.');
  if (option.type === 'string' && option.required) facts.push('required.');
  if (list && minimum(option))
    facts.push(
      'requires at least ' + minimum(option) + (minimum(option) === 1 ? ' value.' : ' values.'),
    );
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
    summary:
      option.description +
      (option.type === 'string' && option.required ? ' (required)' : '') +
      (list && position !== 'only' ? ' (repeatable)' : ''),
    hint:
      visible && !(option.type === 'boolean' && !option.default)
        ? '[default: ' + fallback + ']'
        : undefined,
    body,
  };
}

function reference(cli: Definition) {
  const { debug, options, autoEnv, jsonEnv } = describe(cli);
  const globals: Row[] = options.filter((o) => o.global).map(optionRow);
  const children: Row[] = Object.entries(cli.children ?? {}).map(([name, child]) => {
    const description = child.description ?? '';
    return {
      label: name,
      aliases: child.aliases,
      summary: renderBlock(description, {}).split('\n')[0]!.replace(/\.$/, ''),
      body: [
        description,
        'use ' + code(cli.name + ' ' + name + ' -h') + ' for quick usage.',
      ].filter(Boolean),
    };
  });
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
  if (jsonEnv) {
    add(
      '--json',
      'print JSON; use `--json=false` for text',
      'write one JSON value to stdout. use `--json=false` for text. overrides ' +
        code(jsonEnv) +
        '. defaults to off.',
    );
    env.set(jsonEnv, ['enable JSON output by default.']);
  }
  add('-V, --version', 'show the version', 'print the version and exit.');
  for (const [key, value] of Object.entries(cli.command.environment ?? {}))
    env.set(key, [...(env.get(key) ?? []), value]);
  const environment = [...env].sort(([a], [b]) => a.localeCompare(b));
  return {
    children,
    args: options.filter((o) => o.position === 'only').map(optionRow),
    local: options.filter((o) => !o.global && o.position !== 'only').map(optionRow),
    globals,
    environment,
  };
}

/** render quick or full help for the root, a group or a single command. */
export function renderHelp(
  root: Source,
  view: 'quick' | 'full' = 'quick',
  settings: Display & { path?: readonly string[] } = {},
) {
  const { path, ...options } = settings;
  const cli = select(root, path);
  const display = { ...options, theme: settings.theme ?? cli.theme };
  const style = palette(display);
  const { command } = cli;
  if (view === 'full' && command.fullHelp !== undefined)
    return renderBlock(command.fullHelp, display);
  if (view === 'full') return fullReference(cli, display);
  const { args, local, globals, children } = reference(cli);
  const length = (row: Row) => row.label.length + aliasLabel(row, (s) => s).length;
  const width = Math.max(...[...children, ...args, ...local, ...globals].map(length)) + 3;
  const table = (rows: Row[]) =>
    rows
      .map(
        (r) =>
          '  ' +
          style.bold(r.label) +
          aliasLabel(r, style.dim) +
          ' '.repeat(width - length(r)) +
          r.summary +
          (r.hint ? ' ' + style.dim(r.hint) : ''),
      )
      .join('\n');
  return [
    renderUsage(cli, 'quick', display),
    children.length ? style.action('COMMANDS:') + '\n' + table(children) : '',
    args.length ? style.action('ARGUMENTS:') + '\n' + table(args) : '',
    style.action('OPTIONS:') + '\n' + [table(local), table(globals)].filter(Boolean).join('\n\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

// Use the same group order, option facts and examples for the terminal and manual.
export function fullReference(cli: Definition, display?: Display) {
  const { command } = cli;
  const { args, local, globals, environment, children } = reference(cli);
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
  if (command.forward)
    args.push({
      label: '-- <arg>...',
      summary: '',
      body: [
        'pass every argument after `--` to the handler unchanged.' +
          (command.forward === 'required' ? ' at least one argument is required.' : ''),
      ],
    });
  if (command.description) parts.push(heading('Description'), body(command.description));
  if (cli.path?.length && command.aliases?.length)
    parts.push(heading('Aliases'), body(command.aliases.map(code).join(' · ')));
  for (const group of [children, args, local, globals]) {
    if (group === children && children.length) parts.push(heading('Commands'));
    if (group === args && args.length) parts.push(heading('Arguments'));
    if (group === local) parts.push(heading('Options'));
    for (const row of group) {
      const aliases = display
        ? aliasLabel(row, style.dim)
        : (row.aliases ?? []).map((alias) => ' (' + code(alias) + ')').join('');
      parts.push(title(row.label) + aliases, ...row.body.map(body));
    }
  }
  if (cli.configuration || cli.configurationHelp) {
    parts.push(heading('Configuration'));
    if (cli.configurationHelp) parts.push(body(cli.configurationHelp));
    for (const [flag, description] of Object.entries(cli.configuration ?? {}))
      parts.push(title(flag), body(description));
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
