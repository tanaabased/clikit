import type { Context, Options } from '@tanaab/clikit';

// This pilot stops at the plan. No plugin, cache or Cloud operation runs.
export function run({ path, options, explicit, fail, debug }: Context<Options>) {
  const values = { ...options };
  if (values.source !== undefined) {
    if (explicit.has('repo-root')) fail('choose a source or --repo-root, not both', 2);
    delete values['repo-root'];
  }
  debug('preview only, no operation started');
  return { preview: true, command: path.join(' '), values };
}

export function format(plan: ReturnType<typeof run>) {
  return 'preview only · codex-tools ' + plan.command + '\n' + JSON.stringify(plan.values, null, 2);
}
