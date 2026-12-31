#!/usr/bin/env bun
import { run } from '@tanaab/clikit';
import { configured } from './sources.js';

process.exitCode = await run(configured);
