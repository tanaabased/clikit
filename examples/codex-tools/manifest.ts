#!/usr/bin/env bun
import { createManifest } from '@tanaab/clikit/docs';
import { cli } from './commands.js';

process.stdout.write(JSON.stringify(createManifest(cli)) + '\n');
