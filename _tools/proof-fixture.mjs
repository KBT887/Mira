import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { emitDesignMd } from './lib/tokens.mjs';

// Chromium captures of a three-bar layout for synchronous, browser-free unit tests.
const samples = {
  320: 'iVBORw0KGgoAAAANSUhEUgAAAUAAAAAQCAIAAADoCzG+AAAAYUlEQVR4nOzaoQ3AMAwAwbjK/iunoKTdoC/dkVCTlwO8zzkLaLoWkLWfZ2ZWx/vXEJo8Ovb6Ts6v2MAQJmAIEzCECRjCBAxhAoYwAUOYgCFMwBA2jmygywaGMAFDmIAh7AYAAP//kI++oAAAAAZJREFUAwConA8etyM6vAAAAABJRU5ErkJggg==',
  390: 'iVBORw0KGgoAAAANSUhEUgAAAYYAAAAQCAIAAACdqk9YAAAAY0lEQVR4nOzaIRKAMBAEwRzF/78cBIYnDNBtomOmVty5914ADccCyDjvZ2bWtzzXn9+9jvH+W1YSECJJQIgkASGSBIRIEhAiSUCIJAEhkgSESBIQMs5kgQ4rCQiRJCBEkoCQCwAA//80hf9DAAAABklEQVQDAIzDDx7/k2tYAAAAAElFTkSuQmCC',
  1440: 'iVBORw0KGgoAAAANSUhEUgAABaAAAAAQCAIAAABvME9NAAAAm0lEQVR4nOzasQ3DQAwEQb6h/lumAycOVIAWmklYAZPFXbs7AAAAAGWfAQAAAIi7fuecM/B6/4MmTwHjKeCO9SsAPJMFBwAAAJAncAAAAAB5AgcAAACQJ3AAAAAAeQIHAAAAkCdwAAAAAHkCBwAAAJAncAAAAAB5AgcAAACQd3Z3AAAAAMosOAAAAIA8gQMAAADIEzgAAACAvC8AAAD//xXgQksAAAAGSURBVAMAmdMPHoRyb4UAAAAASUVORK5CYII=',
};

export function artifacts(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mira-artifacts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  emitDesignMd({
    name: 'Visit', direction: 'Put hours above the fold.', voice: 'State the opening time.',
    primitive: { ink: [0, 0, 0], paper: [1, 0, 0] }, semantic: { text: 'ink', surface: 'paper' },
    component: { action: 'text' }, contrast: [['text', 'text', 'surface'], ['ui', 'action', 'surface']],
  }, dir);
  const screenshots = { light: {}, dark: {} };
  for (const [theme, shots] of Object.entries(screenshots)) {
    for (const view of ['320', '390-first', '390', '1440-first', '1440', '1440-stripped']) {
      shots[view] = join(dir, theme + '-' + view + '.png');
      writeFileSync(shots[view], samples[parseInt(view, 10)], 'base64');
    }
  }
  return { screenshots, designMdPath: join(dir, 'DESIGN.md'), tokensCssPath: join(dir, 'tokens.css'),
    tokensJsonPath: join(dir, 'tokens.json') };
}

export async function captureScreens(target, screenshots) {
  const { chromium } = await import(process.env.MIRA_PLAYWRIGHT_PATH
    ? pathToFileURL(process.env.MIRA_PLAYWRIGHT_PATH).href : 'playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const [colorScheme, shots] of Object.entries(screenshots)) {
      await page.emulateMedia({ colorScheme });
      for (const [view, path] of Object.entries(shots)) {
        const width = parseInt(view, 10);
        await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
        await page.goto(pathToFileURL(target).href);
        if (view.endsWith('stripped')) await page.addStyleTag({ content: 'html{filter:grayscale(1)}' });
        await page.screenshot({ path, fullPage: !view.endsWith('first') });
      }
    }
  } finally { await browser.close(); }
}

export function critique() {
  return {
    independentContext: true, keyboardChecked: true,
    zoom: { browser90: true, browser110: true, text200: true, svg4x: true },
    keepSelectors: ['#visit', '#hours', '#open'],
    findings: [{ severity: 'pass', observation: 'Hours visible at 390px', problem: 'None', fix: 'Keep hours in place' }],
  };
}
