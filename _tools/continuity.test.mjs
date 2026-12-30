import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { hasBrowser } from './lib/browser.mjs';
import { verifyTarget, writeReceipt } from './lib/verify.mjs';
import { appendLearningEntry, loadLedger } from './lib/learning-loop.mjs';

const skip = !await hasBrowser();
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-proof-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  return root;
}

test('warn on high variation behind a headline even if each stripe passes contrast', {skip}, async t => {
  const file = path.join(fixture(t),'index.html');
  for (const busy of [true, false]) {
    const fill = busy ? 'repeating-linear-gradient(90deg,#fff 0 3px,#767676 3px 6px)' : '#fff';
    fs.writeFileSync(file, '<style>h1{color:black;font-size:40px;background:' + fill + '}</style><h1>Dinner tonight</h1>');
    const result = await verifyTarget(file, { requireBrowser:true });
    assert.equal(result.browser.browserStatus, 'passed', JSON.stringify(result.browser.findings));
    assert.equal(result.browser.findings.some(f => f.rule === 'busy_heading' && f.severity === 'warn'), busy);
  }
});

test('rendered copy catches a JavaScript template and ignores unrendered strings', {skip}, async t => {
  const file = path.join(fixture(t), 'index.html');
  fs.writeFileSync(file, '<header style="position:sticky;top:0">Opening times</header>' +
    '<main></main><script>const spare = "Contact for pricing";document.querySelector("main").textContent = "Lumen helps teams"</script>');
  const result = await verifyTarget(file, { requireBrowser:true });
  assert.equal(result.ok, false);
  assert.ok(result.browser.findings.some(f => f.rule === 'ai_default_cast'));
  assert.ok(!result.browser.findings.some(f => f.rule === 'withheld_visitor_fact'));
});

test('a passing receipt protects link destinations and multiplicity during revisions', {skip}, async t => {
  const dir = fixture(t), file = path.join(dir,'index.html'), baseline = path.join(dir,'before.json');
  const link = '<a href="#tickets">Tickets</a>';
  const check = (links, previous) => {
    fs.writeFileSync(file, '<style>a{display:block;width:120px;height:50px;color:black}a:focus-visible{outline:3px solid black}</style><h1 id="tickets">Tickets</h1>' + links);
    return verifyTarget(file, { requireBrowser:true, baseline:previous });
  };
  const original = await check(link+link);
  assert.ok(original.ok, JSON.stringify(original.browser.findings));
  writeReceipt(original, baseline);
  assert.ok((await check(link+link, baseline)).ok);
  await assert.rejects(verifyTarget(file, { skipBrowser:true, baseline }), /baseline/i);
  const removed = await check(link, baseline);
  assert.ok(removed.browser.findings.some(f => f.rule === 'wiring_regression' && f.viewport === 768));
  const changed = await check(link + link.replace('#tickets','#home'), baseline);
  assert.equal(changed.ok, false);
  assert.ok(changed.browser.findings.some(f => f.rule === 'wiring_regression'));
  const receipt = JSON.parse(fs.readFileSync(baseline));
  receipt.browser.schemes.light[390].wiring = [];
  fs.writeFileSync(baseline, JSON.stringify(receipt));
  await assert.rejects(check(link, baseline), /baseline/i);
});

test('revision checks compare full labels and effective disabled state', {skip}, async t => {
  const dir = fixture(t), file = path.join(dir, 'index.html'), baseline = path.join(dir, 'before.json');
  const page = '<style>a,button{display:block;background:white;color:black;padding:16px;border:0}' +
    ':focus-visible{outline:3px solid black;outline-offset:2px}</style><main id="hours">Hours</main>' +
    '<a href="#hours">See the opening times for our main gallery and museum before noon</a>' +
    '<div><a href="#hours">Directions</a></div><button onclick="hours.textContent=\'Open\'">Show hours</button>';
  fs.writeFileSync(file, page);
  const original = await verifyTarget(file, { requireBrowser: true });
  assert.ok(original.ok, JSON.stringify(original.browser.findings));
  writeReceipt(original, baseline);
  fs.writeFileSync(file, page.replace('before noon', 'after six').replace('<div>', '<div inert>').replace('<button ', '<button aria-disabled="true" '));
  const changed = await verifyTarget(file, { baseline });
  const lost = changed.browser.findings.filter(f => f.rule === 'wiring_regression' && f.viewport === 390 && f.colorScheme === 'light');
  assert.equal(lost.length, 3);
});

test('new learning entries need a verifiable local evidence link', t => {
  const dir = fixture(t);
  const entry = structuredClone(loadLedger().entries[0]);
  entry.id = 'L-99';
  delete entry.independentVerification.evidence;
  const submit = () => appendLearningEntry(entry, path.join(dir,'ledger.json'));
  assert.ok(submit().errors.some(e => e.includes('evidence')));
  entry.independentVerification.evidence = 'missing.txt';
  assert.ok(submit().errors.some(e => e.includes('evidence')));
  entry.independentVerification.evidence = '05_learning/ledger.json';
  assert.ok(submit().errors.some(e => e.includes('evidence')));
  entry.independentVerification.evidence = '05_LEARNING/LEDGER.JSON';
  assert.ok(submit().errors.some(e => e.includes('evidence')));
  entry.independentVerification.evidence = '_tools/regressions.test.mjs';
  entry.independentVerification.verifiedBy = 'Mira v2';
  assert.ok(submit().errors.some(e => e.includes('verifiedBy')));
  entry.independentVerification.verifiedBy = 'independent-review';
  assert.deepEqual(submit().errors, []);
});
