import { builtins } from './builtins.js';
import { cloud } from './cloud.js';

export const cli = { ...builtins, commands: { ...builtins.commands, cloud } };
