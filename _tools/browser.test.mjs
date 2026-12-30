import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

test('browser discovery falls through a broken Chromium install and honors a pinned driver', async t => {
  const root = mkdtempSync(join(tmpdir(), 'mira-driver-'));
  const original = process.env.MIRA_PLAYWRIGHT_PATH;
  t.after(() => {
    if (original === undefined) delete process.env.MIRA_PLAYWRIGHT_PATH;
    else process.env.MIRA_PLAYWRIGHT_PATH = original;
    rmSync(root, { recursive: true, force: true });
  });
  delete process.env.MIRA_PLAYWRIGHT_PATH;
  const module = join(root, 'browser.mjs');
  copyFileSync(new URL('./lib/browser.mjs', import.meta.url), module);
  const { launchBrowser } = await import(pathToFileURL(module));
  for (const [pkg, body] of [
    ['playwright', 'throw Error("missing Chromium")'],
    ['playwright-core', 'return options.headless'],
  ]) {
    const dir = join(root, 'node_modules', pkg);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.js'), 'exports.chromium = { launch(options) { ' + body + ' } };');
  }
  assert.equal(await launchBrowser(), true);
  assert.equal(await launchBrowser({ headless: false }), false);
  process.env.MIRA_PLAYWRIGHT_PATH = join(root, 'node_modules', 'playwright', 'index.js');
  await assert.rejects(launchBrowser(), /missing Chromium/);
  process.env.MIRA_PLAYWRIGHT_PATH = root;
  writeFileSync(join(root, 'index.mjs'), 'export const chromium = { launch: () => "custom" };');
  assert.equal(await launchBrowser(), 'custom');
});
