import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './browser.mjs';
import { inspectPage } from './render.mjs';
import { detectPatterns } from './patterns.mjs';

export function pageURL(target) {
  if (!target) throw new Error('Supply an HTML file or HTTP(S) URL.');
  if (/^https?:\/\//i.test(target)) return new URL(target).href;
  const file = fs.existsSync(target) ? target : target.split(/[?#]/, 1)[0];
  if (!/\.html?$/i.test(file) || !fs.statSync(file).isFile()) throw new Error('Expected an HTML file.');
  const url = pathToFileURL(path.resolve(file));
  return new URL(target.slice(file.length), url).href;
}

// Capture only the initial load. No clicks, submissions or scrolling.
function observe() {
  const sample = window.__miraSample = { lcpMs: null, layoutShiftSum: null, blockingMs: null };
  for (const [type, key] of [['largest-contentful-paint','lcpMs'], ['layout-shift','layoutShiftSum'], ['longtask','blockingMs']]) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    if (key !== 'lcpMs') sample[key] = 0;
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        if (key === 'lcpMs') sample[key] = Math.round(e.startTime);
        if (key === 'layoutShiftSum' && !e.hadRecentInput) sample[key] += e.value;
        if (key === 'blockingMs') sample[key] += Math.max(0, e.duration - 50);
      }
    }).observe({ type, buffered: true });
  }
}

function measure() {
  const nav = performance.getEntriesByType('navigation')[0];
  const resources = performance.getEntriesByType('resource');
  return { ...window.__miraSample, loadMs: Math.round(nav.loadEventEnd),
    resources: resources.length, transferBytes: resources.reduce((n, r) => n + r.transferSize, nav.transferSize) };
}

function siblingGaps() {
  const gaps = new Set();
  for (const parent of document.querySelectorAll('body,body *')) {
    if (parent.childElementCount < 2 || !/^(block|flow-root|(inline-)?(grid|flex))$/.test(getComputedStyle(parent).display)) continue;
    const boxes = [];
    for (const child of parent.children) {
      if (!child.checkVisibility({ opacityProperty:true, visibilityProperty:true }) || child.closest('[inert]')) continue;
      const { position, float } = getComputedStyle(child);
      if (position === 'absolute' || position === 'fixed' || float !== 'none') continue;
      const rect = child.getBoundingClientRect();
      if (rect.width && rect.height) boxes.push(rect);
    }
    // Follow each aligned row and column in visual order, including wrapped grids.
    for (const [axis,start,end] of [['left','top','bottom'],['top','left','right']]) {
      const edges = new Map();
      for (const rect of boxes.sort((a,b) => a[start] - b[start])) {
        const line = Math.round(rect[axis]), previous = edges.get(line);
        const gap = Math.round(rect[start] - previous);
        if (gap > 0) gaps.add(gap);
        edges.set(line, Math.max(previous ?? -Infinity, rect[end]));
      }
    }
  }
  return [...gaps].sort((a,b) => a-b);
}

function layoutIssues() {
  const issues = [];
  let previousLevel = 0;
  for (const el of document.querySelectorAll('img,button,a[href],input,h1,h2,h3,h4,h5,h6,[role="heading"],p,table,pre')) {
    const rect = el.getBoundingClientRect();
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const broken = el.matches('img') && el.complete && !el.naturalWidth && (el.currentSrc || el.hasAttribute('src') || el.srcset);
    if ((!rect.width || !rect.height) && !broken) continue;
    const note = (rule, detail, fix) => issues.push({ rule, detail, fix,
      x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width || 1, height: rect.height || 1 });
    if (rect.right > innerWidth + 1 && document.documentElement.scrollWidth > innerWidth + 1)
      note('overflow', 'Content extends beyond the viewport.', 'Check fixed widths and wrapping on this element and its parents.');
    if (broken)
      note('broken_image', 'The browser could not load or decode this image.', 'Check the selected source, response and image format.');
    if (el.matches('h1,h2,h3,h4,h5,h6,[role="heading"]') && !el.closest('[aria-hidden="true"]') &&
        !el.matches('[role="none"],[role="presentation"]')) {
      const level = Number(el.getAttribute('aria-level')) || Number(el.tagName[1]) || 2;
      if (previousLevel && level > previousLevel + 1)
        note('skipped_heading', 'Heading level jumps from ' + previousLevel + ' to ' + level + '.',
          'Check the document outline and use the next heading level for a subsection.');
      previousLevel = level;
    }
    if (el.matches('img:not([alt])')) note('missing_alt', 'Image lacks an alt attribute.', 'Describe its purpose or set empty alt for decoration.');
    if (el.matches('button,a') && !el.innerText.trim() && !el.querySelector('img[alt]:not([alt=""])') &&
        !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.title)
      note('check_name', 'No obvious control label.', 'Verify the accessible name in the accessibility tree.');
  }
  return issues;
}

export function budgetWarnings(m) {
  return [['lcpMs',2500,'Check the largest visible image or text and render-blocking assets.'],
    ['layoutShiftSum',0.1,'Reserve dimensions for media and late content.'],
    ['blockingMs',200,'Split long JavaScript tasks.']].filter(([key,limit]) => m[key] > limit)
    .map(([key,limit,fix]) => ({key, limit, fix}));
}

export async function audit(target, out, perfOnly = false) {
  const url = pageURL(target);
  if (!perfOnly && ['audit.json', 'report.html'].some(name => fs.existsSync(path.join(out, name))))
    throw new Error('Choose a fresh report folder with --out.');
  const browser = await launchBrowser();
  const screens = [];
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } });
      await page.addInitScript(observe);
      const response = await page.goto(url, { timeout: 30000 });
      if (response && !response.ok()) throw new Error('Page returned HTTP ' + response.status());
      await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 3000))]));
      await page.waitForTimeout(1000);
      const metrics = await page.evaluate(measure);
      if (Object.values(metrics).some(v => v !== null && !Number.isFinite(v)))
        throw new Error('Page returned invalid timing data.');
      const screen = { width, metrics, warnings: budgetWarnings(metrics) };
      if (!perfOnly) {
        // Load below-fold images only after sampling the initial page performance.
        await page.evaluate(async () => {
          const lazy = [...document.images].filter(img => img.loading === 'lazy' && !img.complete && img.checkVisibility());
          if (lazy.length) {
            const loads = lazy.map(img => {
              img.loading = 'eager';
              return img.decode();
            });
            await Promise.race([Promise.allSettled(loads), new Promise(resolve => setTimeout(resolve, 3000))]);
          }
          document.getAnimations().forEach(a => a.pause());
        });
        screen.gaps = await page.evaluate(siblingGaps);
        screen.findings = [...await page.evaluate(layoutIssues), ...await page.evaluate(detectPatterns)];
        const png = await page.screenshot({ fullPage: true });
        screen.findings.push(...await inspectPage(page, false, { auditOnly: true }));
        screen.pixelWidth = png.readUInt32BE(16);
        screen.pixelHeight = png.readUInt32BE(20);
        screen.image = png.toString('base64');
      }
      screens.push(screen);
      await page.close();
    }
  } finally { await browser.close(); }
  if (!perfOnly) {
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'report.html'), report(screens), { flag: 'wx' });
    for (const s of screens) delete s.image;
    fs.writeFileSync(path.join(out, 'audit.json'), JSON.stringify(screens, null, 2), { flag: 'wx' });
  }
  return screens;
}

const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function report(screens) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width">
<title>Mira · Design review</title><style>
body{margin:4vw auto;padding:0 4vw;max-width:1200px;font:17px/1.5 system-ui;color:#182b29;background:#fafaf7}
h1{font-size:clamp(32px,5vw,60px);letter-spacing:-.05em;margin:0}h2{border-top:2px solid;padding-top:1em}
section{display:grid;grid-template-columns:minmax(0,3fr) minmax(280px,2fr);gap:3vw}
figure{position:relative;margin:0;align-self:start;box-shadow:0 0 0 1px #ccc}img{width:100%;display:block}
a{color:#a32311}figure a{position:absolute;box-sizing:border-box;outline:2px solid #cd371d}
span{background:#a32311;color:white;padding:2px 6px;font-weight:bold}li{margin-bottom:1em}
:target{background:#ffda8155;outline:3px solid #982b08}ol{margin-top:0}small{display:block}
@media(max-width:760px){section{display:block}ol{margin-top:24px}}</style>
<h1>Design review</h1><p>Choose a numbered region to read the finding. These are prompts for review, not proof of AI authorship or a complete accessibility test.</p>
${screens.map(({width,metrics:m,warnings,gaps,findings,image,pixelWidth:w,pixelHeight:h}) => `
<h2>${width}px · ${findings.length} findings</h2>
<p>Load ${m.loadMs} ms · LCP ${m.lcpMs ?? 'unavailable'} ms · Layout shift sum ${m.layoutShiftSum?.toFixed(3) ?? 'unavailable'} · Blocking ${m.blockingMs ?? 'unavailable'} ms · ${m.resources} resources</p>
${gaps.length ? `<p>Distinct sibling gaps (CSS px): ${escape(gaps.join(', '))}. Compare these with your spacing scale.</p>` : ''}
${warnings.map(v=>`<p><strong>${v.key} exceeded ${v.limit}.</strong> ${v.fix}</p>`).join('')}
<section><figure style="max-width:${w}px"><img alt="Page at ${width}px" src="data:image/png;base64,${image}">
${findings.map((f,i)=>`<a id="pin-${width}-${i}" href="#note-${width}-${i}" style="left:${100*f.x/w}%;top:${100*f.y/h}%;width:${100*f.width/w}%;height:${100*f.height/h}%"><span>${i+1}</span></a>`).join('')}
</figure><ol>${findings.map((f,i)=>`<li id="note-${width}-${i}"><a href="#pin-${width}-${i}">${escape(f.rule.replaceAll('_',' '))}</a> · ${escape(f.detail)}<small>${escape(f.fix)}</small></li>`).join('')}</ol></section>`).join('')}
<p>One local sample per viewport, measured one second after font readiness or timeout. Layout shift sums and long-task blocking are lab diagnostics. Confirm fixes with another run.</p></html>`;
}
