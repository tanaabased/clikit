import type { Options } from '@tanaab/clikit';
import type { ConfigContext } from '@tanaab/clikit/config';
import { run as plan, format as formatPlan } from './plan.js';

export async function run(context: ConfigContext<Options, { profile: string }>) {
  const result = plan(context);
  const { profile } = await context.config.app();
  if (profile !== 'local') result.values.profile = profile;
  return result;
}

export const format = formatPlan;
