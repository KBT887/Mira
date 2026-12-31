import { checkedFlags, artifacts, captureScreens } from './proof-fixture.mjs';
import test from 'node:test';
import { hasBrowser } from './lib/browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeTempDir } from './temp-fixture.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { verifyStatic, verifyTarget, verifyReceipt, writeReceipt } from './lib/verify.mjs';
import { checkCreation } from './lib/gates.mjs';
import { loadAllEvidence } from './lib/evidence.mjs';

const MIRA_CLI = fileURLToPath(new URL('./mira.mjs', import.meta.url));

function project(t) {
  const dir = makeTempDir(t, 'mira-');
  const site = join(dir, 'site'), index = join(site, 'index.html');
  mkdirSync(site);
  writeFileSync(index, '<p>Open the guide</p>');
  return { site, index, dir, receipt: join(dir, 'proof.json') };
}

function webJob() {
  const video = loadAllEvidence().videos.find(v => v.basis !== 'excluded' && v.lessons.length);
  return {
    industry: 'saas', triage: 'tweak',
    direction: {
      understanding: {
        whatIsCreated: 'Visible focus ring on the preview action control.',
        audience: 'Keyboard-navigating SaaS workspace users.',
        currentProblem: 'Keyboard users cannot locate the preview button while tabbing.',
        targetOutcome: 'Tabbing onto Preview renders a >=3:1 contrast focus outline.',
        missingInfo: 'none — focus defect reproduced directly in the UI',
        successCriteria: 'Measured focus contrast on Preview reaches at least 3:1.',
      },
      peopleProblem: 'Keyboard users cannot find the preview button.',
      defectScope: 'Make the preview focus ring visible.',
      appliedLessons: [{
        lessonId: video.id + '#1',
        choice: 'Outline',
        rejected: 'Glow',
        test: 'Tab to Preview',
        whyItApplies: 'Keyboard users lose the preview control without a crisp 3:1 focus outline.',
      }],
    },
    creation: {
      viewports: Object.fromEntries([320,390,768,1440].map(w => [w, { checked: true, horizontalOverflowPx: 0 }])),
      contrast: { minTextRatio: 21, minUiRatio: 21 },
      typography: { families: ['Georgia'] },
      interactiveStates: { hover: true, focus: true, loading: true, empty: true, error: true, retry: true, done: true },
      reducedMotionChecked: true, slopFlags: checkedFlags(),
    },
  };
}

test('web creation cannot pass on declarations or a static receipt alone', t => {
  const { site, receipt } = project(t);
  const job = webJob();
  assert.match(checkCreation(job).failures.join(), /receiptPath/);
  writeReceipt(verifyStatic(site), receipt);
  job.creation.receiptPath = receipt;
  assert.match(checkCreation(job).failures.join(), /targetFiles/);
  job.creation.targetFiles = site;
  assert.match(checkCreation(job).failures.join(), /browser/i);
});

test('a light native job honours generated scope and still needs a checked slop report', t => {
  const job = webJob();
  Object.assign(job.creation, artifacts(t));
  delete job.triage;
  Object.assign(job, { industry: 'mobile-ios', scope: 'light' });
  Object.assign(job.direction, {
    nextDecision: 'Find the preview action.',
    existingSystemAudit: 'The existing preview button loses focus.',
    sources: [{ file:'preview', observedAt:'2026-12-01', observation:'Button loses focus.', status:'verified' }],
  });
  job.direction.appliedLessons.push({ ...job.direction.appliedLessons[0], lessonId:
    loadAllEvidence().videos.filter(v => v.lessons.length)[1].id + '#1' });
  assert.deepEqual(checkCreation(job).failures, []);
  job.creation.slopFlags = {};
  assert.match(checkCreation(job).failures.join(), /slopFlags/);
  job.brief = 'Refresh the website for this app';
  assert.match(checkCreation(job).failures.join(), /receiptPath/);
});

test('receipt covers the exact original set including assets and all measured data', t => {
  const { site, dir, index, receipt } = project(t);
  const other = join(dir, 'index.html');
  writeFileSync(other, '<p>Open the guide</p>');
  const result = verifyStatic(site);
  writeReceipt(result, receipt);
  assert.ok(verifyReceipt(receipt, [index]).ok);
  for (const target of [[], '', [other], other, [index, index]]) {
    assert.equal(verifyReceipt(receipt, target).ok, false, JSON.stringify(target));
  }
  writeFileSync(join(site, 'poster.jpg'), 'changed');
  assert.equal(verifyReceipt(receipt, site).ok, false);
  assert.equal(verifyReceipt(receipt, [index]).ok, false);
  writeReceipt({ ...result, files: [], mode: 'rendered', browser: { browserStatus: 'passed' } }, receipt);
  assert.equal(verifyReceipt(receipt).ok, false);
  writeFileSync(receipt, JSON.stringify({ ...result, verifiedAt: 'changed' }));
  assert.match(verifyReceipt(receipt).failures.join(), /integrity/);
});

test('CLI lints visible copy and binds static results', t => {
  const { site, index, receipt } = project(t);
  const run = (...args) => spawnSync(process.execPath, [MIRA_CLI, ...args], { encoding: 'utf8' });
  assert.equal(run('verify', site, '--receipt', receipt).status, 0);
  assert.equal(run('verify-receipt', receipt, site).status, 0);
  writeFileSync(index, '<p>Lorem ipsum</p>');
  assert.equal(run('verify-receipt', receipt, site).status, 1);
  assert.equal(run('lint-copy', site).status, 1);
});

const browser = await hasBrowser();
test('rendered media records visible sources and changes before a toggle resets', { skip: !browser }, async t => {
  const { site, index, receipt } = project(t);
  writeFileSync(join(site, 'private.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="20"/>');
  writeFileSync(index, `<!doctype html><style>
    button {padding:16px;margin:8px} button:focus-visible {outline:3px solid black}
    </style><button aria-pressed="false" onclick="
      this.ariaPressed=String(this.ariaPressed!=='true');
      product.src=this.ariaPressed==='true'?'private.svg?token=secret#view':product.dataset.original">Inside</button>
    <img id="product" width="60" height="40" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
    <script>product.dataset.original=product.src</script>
    <svg width="15" height="16"></svg><svg width="15" height="16"></svg><canvas width="24" height="18"></canvas>
    <img hidden width="10" height="10" src="data:image/png;base64,AAAA">
    <img width="10" height="10" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='0' height='0'/%3E">
    <img width="10" height="10">`);
  const result = await verifyTarget(site, { requireBrowser: true, scheme: 'light' });
  assert.equal(result.ok, true, JSON.stringify(result.browser.findings));
  writeReceipt(result, receipt);
  const check = verifyReceipt(receipt, site, { requireBrowser: true });
  assert.equal(check.ok, true, check.failures.join());
  const { media, interactiveChecks } = check.receipt.browser.schemes.light[390];
  assert.ok(media, 'missing rendered media');
  assert.deepEqual(media.map(m => [m.kind, m.width, m.height]), [
    ['img', 60, 40], ['svg', 15, 16], ['canvas', 24, 18], ['img', 10, 10], ['img', 10, 10],
  ]);
  assert.equal(media[0].format, 'gif');
  assert.equal(media[0].naturalWidth, 1);
  assert.equal(media[1].count, 2);
  const { added, removed } = interactiveChecks.controls[0].mediaChanges;
  assert.deepEqual(removed, [media[0]]);
  assert.deepEqual(added.map(m => [m.format, m.naturalWidth, m.naturalHeight]), [['svg', 30, 20]]);
  assert.doesNotMatch(JSON.stringify([media, interactiveChecks]), /private|secret|file:|data:|R0lGOD/);
});

test('rendered media fails for broken images initially visible or revealed by a control', { skip: !browser }, async t => {
  const { site, index, receipt } = project(t);
  writeFileSync(index, `<!doctype html><style>summary{padding:16px;margin:8px}summary:focus-visible{outline:3px solid black}</style>
    <img width="50" height="30" src="data:image/png;base64,AAAA">
    <details><summary>View inside</summary><img width="60" height="40" src="data:image/gif;base64,AAAA"></details>`);
  const result = await verifyTarget(site, { requireBrowser: true, scheme: 'light' });
  assert.equal(result.ok, false, 'broken images passed verification');
  const findings = result.browser.findings.filter(f => f.viewport === 390 && f.rule === 'broken_image');
  assert.equal(findings.length, 2, JSON.stringify(result.browser.findings));
  const report = result.browser.schemes.light[390];
  assert.equal(report.media[0].broken, true);
  assert.equal(report.interactiveChecks.controls[0].mediaChanges.added[0].broken, true);
  assert.doesNotMatch(JSON.stringify(findings), /data:|AAAA/);
  writeReceipt(result, receipt);
  assert.equal(verifyReceipt(receipt, site, { requireBrowser: true }).ok, false);
});

test('linked local styles are included in the stripped and reduced-motion checks', { skip: !browser }, async t => {
  const { site, index } = project(t);
  writeFileSync(index, '<!doctype html><link rel="stylesheet" href="style.css"><main>A guide</main>');
  writeFileSync(join(site,'style.css'), `
    main {width:500px}
    @layer base { @media(max-width:600px) {main {width:auto !important}} }
    @media(prefers-reduced-motion:reduce) {main {display:none}}`);
  const { browser } = await verifyTarget(site, { requireBrowser:true });
  assert.ok(browser.cssStrip320OverflowPx > 0);
  assert.equal(browser.reducedMotionVisible, false);
});

test('one tab stop counts for a radiogroup only if arrows move focus and selection', { skip: !browser }, async t => {
  const { site, index } = project(t);
  const markup = `<!doctype html><style>button{padding:16px;margin:8px}button:focus-visible{outline:3px solid black}</style>
    <div role="radiogroup" aria-label="Day">
      <button role="radio" tabindex="0" aria-checked="true">First</button>
      <button role="radio" tabindex="-1" aria-checked="false">Second</button>
    </div>`;
  writeFileSync(index, markup);
  const bad = await verifyTarget(site, { requireBrowser:true });
  assert.ok(bad.browser.findings.some(f => f.rule === 'focus_unreachable'));
  writeFileSync(index, markup + `<script>
    document.onkeydown = event => {
      if (!event.key.startsWith('Arrow')) return;
      const buttons = document.querySelectorAll('button');
      const next = buttons[event.key === 'ArrowRight' ? 1 : 0];
      for (const b of buttons) {
        b.tabIndex = b === next ? 0 : -1;
        b.setAttribute('aria-checked', b === next);
      }
      next.focus();
    };
  </script>`);
  const good = await verifyTarget(site, { requireBrowser:true });
  assert.equal(good.ok, true, JSON.stringify(good.browser.findings));
  assert.equal(good.browser.schemes.light[320].focusExpected, 1);
});

test('Chromium measures image pixels, OKLCH, focus, CSS stripping and both schemes', { skip: !browser }, async t => {
  const { site, index, receipt } = project(t);
  const run = async css => {
    writeFileSync(index, `<!doctype html><style>
      body {color:oklch(0 0 0);background:linear-gradient(white,white)}
      button {background:black;color:white;border:0;padding:16px}
      ${css}</style><main><div id="preview">Print this image</div><button type="button" onclick="preview.textContent='Image preview'">Preview</button></main>`);
    return verifyTarget(site, { requireBrowser: true });
  };
  const bad = await run('@media(prefers-color-scheme:dark){div{color:oklch(95% 0 0)}} button:focus{outline:none} main{width:500px}@media(max-width:600px){main{width:auto}}');
  assert.equal(bad.ok, false);
  for (const rule of ['wcag_contrast_failure','focus_invisible','mobile_first_css_strip_overflow']) {
    assert.ok(bad.browser.findings.some(f => f.rule === rule), JSON.stringify(bad.browser));
  }
  const invisible = await run('button {box-shadow:0 1px 3px gray} button:focus{outline:3px solid white;outline-offset:4px}');
  assert.ok(invisible.browser.findings.some(f => f.rule === 'focus_invisible'));
  writeFileSync(index, '<p>Open the guide</p><button tabindex="-1" style="padding:16px">Preview</button>');
  const unreachable = await verifyTarget(site, { requireBrowser: true });
  assert.ok(unreachable.browser.findings.some(f => f.rule === 'focus_unreachable'));
  const good = await run('button:focus-visible{outline:3px solid black;outline-offset:3px}');
  assert.equal(good.ok, true, JSON.stringify(good.browser));
  for (const scheme of ['light','dark']) {
    for (const width of [320,390,768,1440]) {
      const report = good.browser.schemes[scheme][width];
      assert.equal(report.minTextRatio, 21);
      assert.equal(report.minUiRatio, 21);
      assert.equal(report.focusExpected, 1);
      assert.equal(report.focusChecked, 1);
      assert.equal(report.minFocusRatio, 21);
    }
  }
  const job = webJob();
  Object.assign(job.creation, { targetFiles: site, receiptPath: receipt });
  Object.assign(job.creation, artifacts(t));
  await captureScreens(index, job.creation.screenshots);
  writeReceipt(good, receipt);
  assert.deepEqual(checkCreation(job).failures, []);
  for (const change of [
    b => { b.url = 'https://example.org/'; },
    b => { b.cssStrip320OverflowPx = 1; },
    b => { b.reducedMotionVisible = false; },
    b => { b.schemes.dark[1440].samples = 0; },
    b => { b.schemes.light[390].horizontalOverflowPx = 1; },
    b => { delete b.schemes.dark[320].minTextRatio; },
    b => { b.schemes.light[320].errors.push('failed script'); },
    b => { delete b.schemes.light[390]; },
    b => { delete b.schemes.dark[768]; },
    b => { b.schemes.dark[390].minTextRatio = 4.49; },
    b => { b.schemes.light[320].minUiRatio = 2.99; },
    b => { b.schemes.dark[1440].focusChecked = 0; },
    b => { b.schemes.light[320].minFocusRatio = 1; },
  ]) {
    const invalid = structuredClone(good);
    change(invalid.browser);
    writeReceipt(invalid, receipt);
    assert.equal(checkCreation(job).ok, false, String(change));
  }
  writeReceipt(good, receipt);
  writeFileSync(index, '<p>Another site</p>');
  assert.match(checkCreation(job).failures.join(), /changed file/i);
});

test('placebo interactive controls fail with placebo_control until wired to real state mutations', { skip: !browser }, async t => {
  const { site, index, receipt } = project(t);
  const style = `<style>
    body { color: #000; background: #fff; margin: 16px; }
    button, summary { background: #000; color: #fff; border: 0; padding: 16px; margin: 6px; min-height: 44px; min-width: 44px; display: inline-block; }
    button:focus-visible, summary:focus-visible { outline: 3px solid #000; outline-offset: 3px; }
  </style>`;

  // 1. RED: dead/no-op [aria-pressed="false"] toggle button triggers placebo_control (FAIL)
  writeFileSync(index, `<!doctype html>${style}<main>
    <p>Preview sound settings</p>
    <button type="button" aria-pressed="false">Mute audio</button>
  </main>`);
  const deadToggle = await verifyTarget(site, { requireBrowser: true });
  assert.equal(deadToggle.ok, false);
  assert.ok(deadToggle.browser.findings.some(f => f.rule === 'placebo_control'), JSON.stringify(deadToggle.browser.findings));
  assert.ok(deadToggle.browser.interactiveChecks.failed > 0);
  assert.ok(deadToggle.browser.interactiveChecks.byKind.toggle.failed > 0);
  writeReceipt(deadToggle, receipt);
  assert.equal(verifyReceipt(receipt, site, { requireBrowser: true }).ok, false);

  // 2. GREEN: working [aria-pressed="false"] button that toggles aria-pressed passes (PASS)
  writeFileSync(index, `<!doctype html>${style}<main>
    <p>Preview sound settings</p>
    <button id="mute" type="button" aria-pressed="false">Mute audio</button>
  </main><script>
    const mute = document.getElementById('mute');
    mute.addEventListener('click', () => {
      mute.setAttribute('aria-pressed', mute.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
    });
  </script>`);
  const liveToggle = await verifyTarget(site, { requireBrowser: true });
  assert.equal(liveToggle.ok, true, JSON.stringify(liveToggle.browser));
  assert.equal(liveToggle.browser.findings.filter(f => f.rule === 'placebo_control').length, 0);
  assert.equal(liveToggle.browser.interactiveChecks.failed, 0);
  assert.ok(liveToggle.browser.interactiveChecks.passed > 0);
  assert.equal(liveToggle.browser.interactiveChecks.passed, liveToggle.browser.interactiveChecks.checked);
  writeReceipt(liveToggle, receipt);
  assert.equal(verifyReceipt(receipt, site, { requireBrowser: true }).ok, true);

  // 3. RED -> GREEN across tabs ([role="tab"]), radios ([role="radio"]), and <details>/<summary>
  const compositeMarkup = `<!doctype html>${style}<main>
    <p>Schedule and room notes</p>
    <div role="tablist" aria-label="View">
      <button type="button" role="tab" aria-selected="true" aria-controls="p1">Room</button>
      <button type="button" role="tab" aria-selected="false" aria-controls="p2">Menu</button>
    </div>
    <div id="p1" role="tabpanel">Main listening room</div>
    <div id="p2" role="tabpanel" hidden>Evening menu</div>
    <div role="radiogroup" aria-label="Seating">
      <button type="button" role="radio" tabindex="0" aria-checked="true">Bar</button>
      <button type="button" role="radio" tabindex="-1" aria-checked="false">Booth</button>
    </div>
    <details id="faq"><summary id="sum">Parking info</summary><p>Lot behind the alley entrance.</p></details>
  </main>`;
  writeFileSync(index, compositeMarkup + `<script>
    document.getElementById('sum').addEventListener('click', e => e.preventDefault());
  </script>`);
  const deadComposite = await verifyTarget(site, { requireBrowser: true });
  assert.equal(deadComposite.ok, false);
  assert.ok(deadComposite.browser.interactiveChecks.byKind.tab.failed > 0);
  assert.ok(deadComposite.browser.interactiveChecks.byKind.radio.failed > 0);
  assert.ok(deadComposite.browser.interactiveChecks.byKind.details.failed > 0);

  writeFileSync(index, compositeMarkup + `<script>
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    tabs.forEach((tab, idx) => tab.addEventListener('click', () => {
      tabs.forEach((t, j) => {
        t.setAttribute('aria-selected', String(j === idx));
        document.getElementById(t.getAttribute('aria-controls')).hidden = j !== idx;
      });
    }));
    const radios = [...document.querySelectorAll('[role="radio"]')];
    function selectRadio(idx) {
      radios.forEach((r, j) => {
        r.tabIndex = j === idx ? 0 : -1;
        r.setAttribute('aria-checked', String(j === idx));
      });
      radios[idx].focus();
    }
    radios.forEach((r, idx) => r.addEventListener('click', () => selectRadio(idx)));
    document.querySelector('[role="radiogroup"]').addEventListener('keydown', e => {
      if (!e.key.startsWith('Arrow')) return;
      const cur = radios.indexOf(document.activeElement);
      if (cur === -1) return;
      selectRadio(e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? (cur + 1) % radios.length
        : (cur - 1 + radios.length) % radios.length);
    });
  </script>`);
  const liveComposite = await verifyTarget(site, { requireBrowser: true });
  assert.equal(liveComposite.ok, true, JSON.stringify(liveComposite.browser));
  assert.equal(liveComposite.browser.interactiveChecks.failed, 0);
  assert.ok(liveComposite.browser.interactiveChecks.byKind.tab.passed > 0);
  assert.ok(liveComposite.browser.interactiveChecks.byKind.radio.passed > 0);
  assert.ok(liveComposite.browser.interactiveChecks.byKind.details.passed > 0);
});
