import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from './browser.mjs';
import { detectPatterns } from './patterns.mjs';
import { pageURL } from './audit.mjs';
import { SOURCE_EXTENSIONS, verifyStatic } from './verify.mjs';

export function watch(dir, log = console.log) {
  if (!dir || !fs.statSync(dir).isDirectory()) throw new Error('Supply a source folder.');
  const pending = new Set();
  let timer;
  const watcher = fs.watch(dir, { recursive: true }, (_, name) => {
    if (!name || !SOURCE_EXTENSIONS.has(path.extname(name).toLowerCase()) ||
        name.split(path.sep).some(part => ['.git','node_modules','dist','build','.next'].includes(part))) return;
    pending.add(name);
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const file of pending) {
        try {
          const target = path.join(dir, file);
          if (!fs.lstatSync(target).isFile()) continue;
          const { staticFindings, copyFindings } = verifyStatic(target);
          log(JSON.stringify({ file, findings: [...staticFindings, ...copyFindings] }));
        } catch (e) {
          if (e.code !== 'ENOENT') log(e.message);
        }
      }
      pending.clear();
    }, 180);
  });
  watcher.on('close', () => clearTimeout(timer));
  return watcher;
}

export async function editor(browser, url, out) {
  const preview = await browser.newPage();
  await preview.goto(url);
  const panel = await browser.newPage({ viewport: { width: 480, height: 640 } });
  // Only the separate, local control window receives access to the save operation.
  await panel.exposeFunction('applyCSS', async (css, width) => {
    await preview.setViewportSize({ width, height: 844 });
    await preview.evaluate(text => {
      let style = document.querySelector('style[data-mira-preview]');
      if (!style) {
        style = document.createElement('style');
        style.dataset.miraPreview = '';
        document.head.append(style);
      }
      style.textContent = text;
      if (!style.sheet) throw new Error('Page blocked the preview stylesheet.');
    }, css);
    const issues = await preview.evaluate(detectPatterns);
    return issues.map(i => i.detail).join('\n') || 'No pattern flags at ' + width + 'px.';
  });
  await panel.exposeFunction('saveCSS', css => fs.writeFileSync(out, css, { flag: 'wx' }));
  await panel.setContent(`<!doctype html><title>Mira · CSS preview</title>
<style>body{margin:24px;font:16px system-ui;background:#102824;color:white}textarea{box-sizing:border-box;width:100%;padding:14px;font:15px monospace}button,select{font:inherit;padding:8px}output{display:block;white-space:pre-wrap;margin-top:16px}</style>
<h1>Live CSS</h1><p>Place this window beside the preview. Save writes a new patch once.</p>
<textarea aria-label="CSS" rows="12" spellcheck="false"></textarea>
<select aria-label="Viewport"><option>1440</option><option>390</option></select>
<button>Reset</button> <button>Save CSS</button><output aria-live="polite"></output>
<script>
const [reset, save] = document.querySelectorAll('button');
const input = document.querySelector('textarea'), size = document.querySelector('select'), statusBox = document.querySelector('output');
let timer, version = 0;
function update() {
  clearTimeout(timer);
  const id = ++version;
  timer = setTimeout(async () => {
    try {
      const result = await applyCSS(input.value, Number(size.value));
      if (id === version) statusBox.textContent = result;
    } catch (e) { statusBox.textContent = e.message; }
  }, 150);
}
input.oninput = size.onchange = update;
reset.onclick = () => { input.value = ''; update(); };
save.onclick = async () => {
  try { await saveCSS(input.value); save.textContent = 'Saved'; save.disabled = true; }
  catch (e) { statusBox.textContent = e.message; }
};
update();
</script>`);
  return { preview, panel };
}

export async function live(target, out) {
  const url = pageURL(target);
  if (!out.endsWith('.css') || fs.existsSync(out)) throw new Error('Choose a new .css file with --out.');
  const browser = await launchBrowser({ headless: false });
  try {
    const { panel, preview } = await editor(browser, url, out);
    await Promise.race([panel.waitForEvent('close', {timeout:0}), preview.waitForEvent('close', {timeout:0})]);
  } finally { await browser.close(); }
}
