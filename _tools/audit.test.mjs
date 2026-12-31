import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { audit, budgetWarnings, pageURL } from './lib/audit.mjs';
import { editor, watch } from './lib/workflow.mjs';
import { hasBrowser, launchBrowser } from './lib/browser.mjs';

const skip = !await hasBrowser();
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-review-'));
  t.after(() => fs.rmSync(dir, { force:true, recursive:true }));
  const html = path.join(dir,'index.html');
  fs.writeFileSync(html, '<h1 style="width:500px">News</h1><button></button>');
  return { html, dir };
}

test('local page addresses preserve fragments and query strings', t => {
  const {html} = fixture(t);
  assert.match(pageURL(html + '#x'), /index.html#x$/);
  assert.match(pageURL(html + '?q=one?two#x'), /index.html\?q=one\?two#x$/);
});

test('budgets distinguish missing, threshold and over-budget samples', () => {
  assert.deepEqual(budgetWarnings({ lcpMs:null, layoutShiftSum:0.1, blockingMs:200 }), []);
  assert.equal(budgetWarnings({ lcpMs:2600, layoutShiftSum:0.2, blockingMs:220 }).length, 3);
  assert.throws(() => pageURL('javascript:alert(1)'));
});

test('audit links viewport-specific findings to embedded screenshots', {skip}, async t => {
  const { html,dir } = fixture(t);
  const screens = await audit(html,dir);
  assert.deepEqual(screens.map(s=>s.findings.map(f=>f.rule)), [['overflow','check_name'],['check_name']]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'audit.json'))), screens);
  const report = fs.readFileSync(path.join(dir,'report.html'),'utf8');
  await assert.rejects(audit(html,dir), /fresh report folder/);
  assert.match(report,/href="#note-390-0"/);
  assert.match(report,/data:image\/png;base64,iVBOR/);
  assert.ok(screens.every(s=>s.metrics.loadMs >= 0));
});

test('standalone audit reports text, heading and image defects without flagging controls', {skip}, async t => {
  const { html, dir } = fixture(t);
  fs.writeFileSync(html, `<!doctype html><h1>Orders</h1><h2 hidden>Hidden</h2>
    <h3>Shipping</h3><h2>Returns</h2><div role="heading" aria-level="3">Policy</div>
    <p style="color:#ddd">Low contrast</p><p style="font-size:9px">Tiny</p>
    <p style="font-size:12px">Boundary</p><span hidden style="font-size:8px">Hidden</span>
    <p style="font-size:24px;color:#888">Large text</p>
    <img src="missing.png" alt="Unavailable" width="90" height="60">
    <img hidden src="also-missing.png" alt=""><img alt="Logo" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'/%3E">`);
  for (const {findings} of await audit(html,dir)) {
    assert.deepEqual(findings.map(f=>f.rule).sort(),
      ['broken_image','skipped_heading','tiny_text','wcag_contrast_failure']);
    assert.match(findings.find(f=>f.rule === 'wcag_contrast_failure').detail, /Low contrast.*:1/);
    assert.ok(findings.every(f=>f.width > 0 && f.height > 0 && f.fix));
  }
});

test('audit can measure text under image CSP and locate a collapsed broken image', {skip}, async t => {
  const { html, dir } = fixture(t);
  fs.writeFileSync(html, `<meta http-equiv="Content-Security-Policy" content="img-src 'self'">
    <p style="color:#ccc">Receipt</p><img alt="" src="missing.png">
    <img hidden alt="" src="hidden.png">`);
  for (const screen of await audit(html,dir))
    assert.deepEqual(screen.findings.map(f=>f.rule).sort(), ['broken_image','wcag_contrast_failure']);
});

test('audit checks offscreen lazy images and excludes disabled control contrast', {skip}, async t => {
  const {html,dir} = fixture(t);
  fs.writeFileSync(html, `<h1>Draft</h1><button disabled>Save draft</button>
    <div style="height:9000px"></div><img loading="lazy" src="missing.png" alt="Cover" width="90" height="60">`);
  for (const screen of await audit(html,dir))
    assert.deepEqual(screen.findings.map(f=>f.rule), ['broken_image']);
});

test('audit lists distinct rendered sibling gaps without scoring them', {skip}, async t => {
  const {html,dir} = fixture(t);
  fs.writeFileSync(html, `<!doctype html><style>
    div {width:20px;height:12px}
    .grid {display:grid;grid-template-columns:20px 20px;gap:16px 8px}
    .row {display:flex;gap:24px}
    </style>
    <section><div></div><div style="margin-top:13px"></div><div hidden></div>
      <div style="margin-top:19px"></div><div style="margin-top:9px"></div>
      <div style="margin-top:22px"></div></section>
    <section class="grid"><div></div><div></div><div></div><div></div></section>
    <section class="row"><div></div><div></div><div style="position:absolute;left:150px"></div></section>`);
  for (const {gaps,findings} of await audit(html,dir)) {
    assert.deepEqual(gaps, [8,9,13,16,19,22,24]);
    assert.deepEqual(findings, []);
  }
  assert.match(fs.readFileSync(path.join(dir,'report.html'),'utf8'), /8, 9, 13, 16, 19, 22, 24/);
});

test('audit flags a label closer to the previous text field in its column', {skip}, async t => {
  const {html,dir} = fixture(t);
  const pair = (id, attrs = '', previous = '') => `<form><input ${previous}>
    <label for="${id}">${id}</label><input id="${id}" ${attrs}></form>`;
  fs.writeFileSync(html, `<!doctype html><style>
    form {margin:0} label, input:not([hidden]), textarea {display:block}
    label {margin-top:4px} label + input, textarea {margin-top:36px}
    #near {margin-top:12px} #inline, label[for=inline] {display:inline-block;margin:0}
    label[for=hiddenLabel] {opacity:0}
    </style>
    <input style="margin-left:1px"><label for="city">Departure city</label><textarea id="city"></textarea>
    ${pair('inactive','','inert')}
    <form><div style="height:0;overflow:hidden;position:relative">
      <input style="position:absolute;bottom:0"></div>
      <label for="clipped">Clipped</label><input id="clipped"></form>
    ${pair('near')}${pair('inline')}${pair('hiddenLabel')}
    ${pair('hiddenField','style="visibility:hidden"')}${pair('hiddenPrevious','','hidden')}
    ${pair('column','','style="margin-left:190px"')}${pair('box','type="checkbox"')}${pair('choice','type="radio"')}
    <form><input></form><form><label for="other">Other</label><input id="other"></form>`);
  for (const {findings} of await audit(html,dir)) {
    const notes = findings.filter(f => f.rule === 'label_proximity');
    assert.deepEqual(notes.map(n => n.detail.split(' is ')[0]), ['Departure city']);
    assert.match(notes[0].detail, /Departure city.*4px.*36px/);
    assert.ok(notes[0].width > 0 && notes[0].height > 0 && notes[0].fix);
  }
});

test('audit flags drifting card actions only in matching rows', {skip}, async t => {
  const {html,dir} = fixture(t);
  const row = (caption, extra = '', style = '') => `<section>
    <article><p>Window</p><button>${caption}</button></article>
    <article style="${style}"><p>Aisle<br>Near the front</p>${extra}</article></section>`;
  fs.writeFileSync(html, `<!doctype html><style>
    section {display:grid;grid-template-columns:1fr 1fr;gap:20px;max-width:700px}
    @media(max-width:540px) {section {grid-template-columns:1fr}}
    article {padding:12px} p {margin:0 0 12px;line-height:24px}
    button {min-width:120px}
    </style>
    ${row('Select','<button>Select</button><button hidden>More</button>')}
    ${row('Book','<button>View</button>')}
    <section><article class="news"><p>Short</p><button>More</button></article>
      <article class="help"><p>Long<br>Two lines</p><button>More</button></article></section>
    <section><article><p>Short</p><footer><button>Reserve</button></footer></article>
      <article><p>Long<br>Two lines</p><footer><button>Reserve</button></footer></article></section>
    <section class="card-row"><article><p>Short</p><button>Book pickup</button></article>
      <article><p>Long<br>Two lines</p><button>Book delivery</button></article></section>
    ${row('Edit','<button>Edit</button><button>Delete</button>')}
    ${row('Save','<button>Save</button>','width:160px')}
    ${row('Open','<button>Open</button>','margin-top:24px')}
    ${row('Buy','<button>Buy</button>','margin-bottom:24px')}
    ${row('Read','<button>Read</button>','padding-left:60px')}
    <section><article><p>Short</p><button>Go</button></article>
      <article><p>Long<br>Two lines</p><button style="visibility:hidden">Go</button></article></section>
    <section><article><p>Short</p><button>Join</button></article>
      <article><p>Short</p><button style="margin-top:24px">Join</button></article></section>`);
  for (const {width, findings} of await audit(html,dir)) {
    const notes = findings.filter(f => f.rule === 'card_action_drift');
    assert.deepEqual(notes.map(n => n.detail.match(/“([^”]+)”/)[1]), width === 390 ? [] : ['Select','Reserve','Book delivery']);
    if (notes.length) {
      assert.match(notes[0].detail, /Select.*24px/);
      assert.ok(notes[0].width > 0 && notes[0].height > 0 && notes[0].fix);
    }
  }
});

test('published example reproduces both findings and repairs at both widths', {skip}, async t => {
  const {dir} = fixture(t);
  const guide = new URL('../docs/audits/guide.html', import.meta.url);
  const { fileURLToPath } = await import('node:url');
  for (const variant of ['before','after']) {
    const screens = await audit(fileURLToPath(guide) + '?' + variant, path.join(dir,variant));
    for (const screen of screens) {
      assert.deepEqual(screen.findings.map(f => f.rule), variant === 'before' ? ['clipped_heading','vague_link_labels'] : []);
    }
  }
});

test('preview applies, resets, resizes and exports CSS without editing the original', {skip}, async t => {
  const { html,dir } = fixture(t);
  const out = path.join(dir,'patch.css');
  const browser = await launchBrowser();
  try {
    const {preview,panel} = await editor(browser,pageURL(html),out);
    const css = 'h1 { color: red }';
    await panel.fill('textarea',css);
    await panel.selectOption('select','390');
    await preview.waitForFunction(() => innerWidth === 390 && getComputedStyle(document.querySelector('h1')).color === 'rgb(255, 0, 0)');
    await panel.click('text=Save CSS');
    await panel.waitForSelector('text=Saved');
    assert.equal(fs.readFileSync(out,'utf8'),css);
    await panel.click('text=Reset');
    await preview.waitForFunction(() => !document.querySelector('[data-mira-preview]').textContent);
    assert.doesNotMatch(fs.readFileSync(html,'utf8'), /red/);
  } finally { await browser.close(); }
});

test('watch checks changed source on save', {timeout:5000}, async t => {
  const {dir,html} = fixture(t);
  const {promise,resolve} = Promise.withResolvers();
  const watcher = watch(dir,resolve);
  t.after(()=>watcher.close());
  fs.writeFileSync(html,'<div style="background:linear-gradient(#7c3aed,#6366f1)">x</div>');
  const result = JSON.parse(await promise);
  assert.equal(result.file,'index.html');
  assert.ok(result.findings.length);
});
