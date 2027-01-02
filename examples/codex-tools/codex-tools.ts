#!/usr/bin/env bun
import { run } from '@tanaab/clikit';
import { cli } from './commands.js';

process.exitCode = await run(cli);
