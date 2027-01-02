#!/usr/bin/env bun
import { renderMarkdown } from '@tanaab/clikit/docs';
import { cli } from './commands.js';

process.stdout.write(renderMarkdown(cli, process.argv.slice(2)));
