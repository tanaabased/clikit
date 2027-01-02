#!/usr/bin/env bun
import { run } from '@tanaab/clikit';
import { port } from './port-command.js';

process.exitCode = await run(port);
