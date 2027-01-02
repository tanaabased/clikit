import type { Context, Options } from '@tanaab/clikit';

// This pilot stops at the plan. No plugin, cache or Cloud operation runs.
export function run({ path, options, explicit, fail, debug, warn }: Context<Options>) {
  const values = { ...options };
  if (values.source !== undefined) {
    if (explicit.has('repo-root'))
      fail(
        {
          message: 'two plugin sources supplied',
          reason: 'the positional source and --repo-root both select a plugin.',
          steps: ['keep one source and remove the other.', 'run the preview again.'],
          link: 'https://github.com/tanaabased/codex-tools#readme',
        },
        2,
      );
    delete values['repo-root'];
  }
  if (path.join(' ') === 'cache sync' && !values['dry-run']) {
    warn({
      message: 'a live sync can remove extra managed files.',
      impact: 'managed files missing from the source may be deleted.',
      steps: ['review the plan with --dry-run first.'],
    });
  }
  debug('preview only, no operation started');
  return { preview: true, command: path.join(' '), values };
}

export function format(plan: ReturnType<typeof run>, { style, path, supplied }: Context<Options>) {
  const action = path.at(-1)!;
  const command = [style.bold('codex-tools'), ...path.slice(0, -1), style.action(action)].join(' ');
  const fields = Object.entries(plan.values).filter(([, value]) => value !== undefined);
  const width = Math.max('plan'.length, ...fields.map(([name]) => name.length)) + 3;
  const row = (name: string, value: string) => '  ' + name.padEnd(width) + value;
  const targets = new Set([
    'source',
    'repo-root',
    'codex-home',
    'cache-path',
    'marketplace',
    'marketplace-path',
    'config',
    'package',
    'profile',
  ]);
  return [
    command,
    row('plan', style.success('ready') + ' ' + style.bold('(preview only)')),
    ...fields.map(([name, value]) => {
      const text = typeof value === 'boolean' ? (value ? 'on' : 'off') : JSON.stringify(value);
      if (targets.has(name)) return row(name, style.target(text));
      return row(name, supplied.has(name) ? text : style.dim(text));
    }),
  ].join('\n');
}
