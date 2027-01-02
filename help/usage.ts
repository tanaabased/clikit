import { select, type Source } from '../runtime/routes.js';
import type { Definition } from '../command.js';
import { describe, minimum, type Field } from '../input/definition.js';
import { indent, markdownBlock, palette, renderBlock, type Display } from './terminal.js';

function repeat(field: Field, named: boolean, min = minimum(field.option)) {
  const item = named ? field.flag : field.metavar;
  if (field.option.type === 'string') return min ? item : '[' + item + ']';
  const list =
    min > 3 ? item + '... (min ' + min + ')' : Array(Math.max(min, 1)).fill(item).join(' ') + '...';
  return min ? list : '[' + list + ']';
}

function builtins(cli: Definition) {
  const flags = [];
  if (cli.command.auto) flags.push('--auto');
  if (cli.debug !== false) flags.push('--debug');
  flags.push('-h', '--help');
  if (cli.command.json) flags.push('--json');
  return [...flags, '--version', ...Object.keys(cli.configuration ?? {})];
}

function usage(cli: Definition, view: 'quick' | 'full', display: Display = {}) {
  const { options } = describe(cli);
  const { bold, dim } = palette(display);
  const suffix = cli.path?.length ? ' ' + cli.path.join(' ') : '';
  const name = bold(cli.name.slice(0, cli.name.length - suffix.length)) + suffix;
  const input = options.find((o) => o.position);
  const common = builtins(cli);
  const forms = cli.command.forms;
  const compact = dim('[options]');
  const tail =
    cli.command.forward === 'required'
      ? ' -- <arg>...'
      : cli.command.forward
        ? ' ' + dim('[-- <arg>...]')
        : '';
  const expand = (fields: Field[]) => {
    const flags = [...fields.map((o) => o.flag), ...common].map(
      (flag) => '  ' + dim('[' + flag + ']'),
    );
    // Everything after the separator belongs to the child.
    if (tail) flags.push(' ' + tail);
    return flags;
  };
  if (cli.children)
    return view === 'quick'
      ? name + ' <command> ' + compact
      : [name + ' <command>', ...expand(options)].join('\n');
  if (forms) {
    return (view === 'quick' ? forms.slice(0, 1) : forms)
      .map((form) => {
        const required = form.required.map((key) => {
          const field = options.find((o) => o.name === key)!;
          return field.option.type === 'list'
            ? repeat(field, true, Math.max(1, minimum(field.option)))
            : field.flag;
        });
        if (view === 'quick') return [name, compact, ...required].join(' ') + tail;
        return [
          dim('# should ' + form.outcome),
          [name, ...required].join(' '),
          ...expand(options.filter((o) => o.global || form.optional.includes(o.name))),
        ].join('\n');
      })
      .join('\n\n');
  }
  const required = options
    .filter((o) => !o.position && minimum(o.option) > 0)
    .map((o) => repeat(o, true));
  const positional = (field: Field, named: boolean) => {
    const text = repeat(field, named);
    return minimum(field.option) ? text : dim(text);
  };
  const paths = [input ? positional(input, false) : '', ...required].filter(Boolean).join(' ');
  if (view === 'quick' && cli.path) return [name, paths, compact].filter(Boolean).join(' ') + tail;
  if (view === 'quick') return [name, compact, paths].filter(Boolean).join(' ') + tail;
  const preferred = [name, paths].filter(Boolean).join(' ');
  const lines =
    input && input.position !== 'only'
      ? [
          preferred + ' ' + compact + tail,
          [name, positional(input, true), ...required, compact].join(' ') + tail,
          '',
        ]
      : [];
  return [
    ...lines,
    preferred,
    ...expand(options.filter((o) => !o.position && !minimum(o.option))),
  ].join('\n');
}

/** render just the usage heading and synopsis for the selected route. */
export function renderUsage(
  root: Source,
  view: 'quick' | 'full' = 'quick',
  display: Display & { path?: readonly string[] } = {},
) {
  const cli = select(root, display.path);
  display = { ...display, theme: display.theme ?? cli.theme };
  const override = cli.command.usage?.[view];
  const text = override === undefined ? usage(cli, view, display) : renderBlock(override, display);
  return palette(display).action('USAGE:') + (view === 'full' ? '\n\n' : '\n') + indent(text);
}

export function manualUsage(cli: Definition) {
  return cli.command.usage?.full === undefined
    ? markdownBlock({ literal: usage(cli, 'full') })
    : markdownBlock(cli.command.usage.full);
}
