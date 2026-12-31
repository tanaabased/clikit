#!/usr/bin/env bun
import { renderMarkdown } from '@tanaab/clikit/docs';
import { configured } from './sources.js';

const { cli, argv, finish } = await configured.prepare();
try {
  process.stdout.write(renderMarkdown(cli, argv));
} finally {
  await finish();
}
