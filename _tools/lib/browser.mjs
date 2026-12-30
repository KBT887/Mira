import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Use known install roots, never arbitrary projects listed in a shared browser cache.
function* drivers() {
  const custom = process.env.MIRA_PLAYWRIGHT_PATH;
  if (custom) {
    const entry = fs.statSync(custom).isDirectory() ? path.join(custom, 'index.mjs') : custom;
    yield pathToFileURL(entry).href;
    return;
  }
  yield 'playwright';
  yield 'playwright-core';
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return;
  const root = path.join(process.env.LOCALAPPDATA, 'Programs', 'Python');
  if (!fs.existsSync(root)) return;
  for (const version of fs.readdirSync(root).filter(v => /^Python3\d+$/.test(v)).sort().reverse()) {
    const entry = path.join(root, version, 'Lib/site-packages/playwright/driver/package/index.mjs');
    if (fs.existsSync(entry)) yield pathToFileURL(entry).href;
  }
}

export async function launchBrowser(options = {}) {
  let failure;
  for (const driver of drivers()) {
    try {
      const mod = await import(driver);
      return await (mod.chromium ?? mod.default?.chromium).launch({ headless: true, ...options });
    } catch (err) {
      // A Node package can be present without its matching Chromium build.
      if (err.code !== 'ERR_MODULE_NOT_FOUND' || process.env.MIRA_PLAYWRIGHT_PATH) failure ??= err;
    }
  }
  if (failure) throw failure;
  throw new Error('Install Playwright and Chromium or set MIRA_PLAYWRIGHT_PATH to a Playwright entry file.');
}

export async function hasBrowser() {
  try {
    const browser = await launchBrowser();
    await browser.close();
    return true;
  } catch (err) {
    if (process.env.MIRA_PLAYWRIGHT_PATH || process.env.MIRA_REQUIRE_BROWSER === '1') throw err;
    return false;
  }
}
