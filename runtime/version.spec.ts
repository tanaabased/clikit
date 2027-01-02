import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { displayVersion } from './version.js';

describe('displayVersion', () => {
  it('should use a stamp first and print a single v', () => {
    assert.equal(displayVersion('v1.2.3', 'absent'), 'v1.2.3');
    assert.equal(displayVersion('1.2.3', 'absent'), 'v1.2.3');
    assert.equal(displayVersion('', 'absent'), 'v0.0.0-unreleased');
  });
  it('should stop at the installed CLI instead of borrowing the host app version', () => {
    const root = mkdtempSync(join(tmpdir(), 'clikit-version-'));
    try {
      const pkg = join(root, 'node_modules', '@scope', 'sample');
      const bin = join(pkg, 'bin', 'cli.js');
      mkdirSync(join(pkg, 'bin'), { recursive: true });
      writeFileSync(bin, '');
      writeFileSync(join(root, 'package.json'), '{"version":"9.0.0"}');
      assert.equal(displayVersion('', bin), 'v0.0.0-unreleased');
      writeFileSync(join(pkg, 'package.json'), '{"version":"2.4.0-rc.1"}');
      assert.equal(displayVersion('', bin), 'v2.4.0-rc.1');
      assert.equal(displayVersion('3.0.0', bin), 'v3.0.0');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
