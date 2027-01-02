#!/usr/bin/env bun
import { run } from '@tanaab/clikit';
import { cli } from './cli.js';

process.exitCode = await run(cli);
