import { Ansis } from 'ansis';

import type { Command, Options } from './command.js';

function optionRow([name, option]: [string, Options[string]]) {
  const value =
    option.type === 'boolean'
      ? ''
      : option.type === 'list'
        ? ' <value>...'
        : ' <' + option.type + '>';
  const label = '--' + name + value;
  const fallback =
    option.type === 'boolean'
      ? option.default
        ? 'on'
        : 'off'
      : option.type === 'list'
        ? JSON.stringify(option.default)
        : String(option.default);
  const detail = [option.description, '[default: ' + fallback + ']'];
  if (option.env) detail.push('overrides ' + option.env + '.');
  if (option.type === 'string' && option.choices)
    detail.push('choices: ' + option.choices.join(', ') + '.');
  if (option.type === 'number') {
    if (option.min !== undefined) detail.push('min: ' + option.min + '.');
    if (option.max !== undefined) detail.push('max: ' + option.max + '.');
  }
  return { label, quick: detail.slice(0, 2).join(' '), full: detail.join(' '), flags: [label] };
}

export function reference(command: Command) {
  const local = Object.entries(command.options)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(optionRow);
  const global: typeof local = [];
  if (command.debug)
    global.push({
      label: '--debug',
      quick: 'send diagnostics to stderr',
      full:
        `send diagnostics to stderr. select --debug=${command.debug.namespace} or use --debug=false to silence diagnostics.` +
        (command.debug.env ? ' overrides ' + command.debug.env + '.' : ''),
      flags: ['--debug'],
    });
  global.push({
    label: '-h / --help',
    quick: 'show quick / full help',
    full: 'use -h for quick usage or --help for this reference.',
    flags: ['-h', '--help'],
  });
  if (command.json)
    global.push({
      label: '--json',
      quick: 'print JSON',
      full: 'write one JSON value to stdout. defaults to off.',
      flags: ['--json'],
    });
  global.push({
    label: '-V, --version',
    quick: 'show the version',
    full: 'print the version and exit.',
    flags: ['--version'],
  });
  const environment: [string, string][] = [
    ['FORCE_COLOR', 'set to 1 to color redirected help.'],
    ['NO_COLOR', 'set a nonempty value to disable color.'],
  ];
  if (command.debug) {
    environment.unshift(['DEBUG', 'select diagnostic namespaces when no command override is set.']);
    environment.push(['RUNNER_DEBUG', 'set to 1 to enable diagnostics when no selector is set.']);
  }
  const rows = [...local, ...global];
  return {
    local,
    global,
    rows,
    environment,
    usage: [command.name, ...rows.flatMap((row) => row.flags.map((f) => '  [' + f + ']'))],
  };
}

export function renderHelp(
  command: Command,
  view: 'quick' | 'full' = 'quick',
  color = false,
): string {
  const { local, global, rows, environment, usage } = reference(command);
  const { bold, dim, tp } = new Ansis(color ? 3 : 0).extend({ tp: '#00c88a' });
  if (view === 'quick') {
    const width = Math.max(...rows.map((r) => r.label.length)) + 2;
    const table = (group: typeof rows) =>
      group
        .map((row) => '  ' + bold(row.label) + ' '.repeat(width - row.label.length) + row.quick)
        .join('\n');
    return [
      tp('USAGE:'),
      '  ' + bold(command.name) + ' ' + dim('[options]'),
      '',
      tp('OPTIONS:'),
      [table(local), table(global)].filter(Boolean).join('\n\n'),
    ].join('\n');
  }
  const entry = (label: string, detail: string) => '  ' + bold(label) + '\n\n  ' + detail;
  const sections = [
    tp('USAGE:'),
    ['  ' + bold(command.name), ...usage.slice(1).map((line) => '  ' + dim(line))].join('\n'),
    tp('DESCRIPTION:'),
    '  ' + command.description,
    tp('OPTIONS:'),
    ...rows.map((row) => entry(row.label, row.full)),
    tp('ENVIRONMENT:'),
    ...environment.map(([key, info]) => entry(key, info)),
  ];
  if (command.examples?.length)
    sections.push(
      tp('EXAMPLES:'),
      ...command.examples.map((ex) => '  ' + dim('# should ' + ex.outcome) + '\n  ' + ex.command),
    );
  return sections.join('\n\n');
}
