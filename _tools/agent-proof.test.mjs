import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { makeDomReceiptForFile, makeTempDir, writePngFile } from './phase4-fixture.mjs';
import { hasBrowser } from './lib/browser.mjs';
import { verifyStatic, verifyTarget, verifyReceipt, writeReceipt } from './lib/verify.mjs';
import { verifyPrint, verifyPrintReceipt, writePrintReceipt } from './lib/print-verify.mjs';
import { agentProof } from './lib/agent-proof.mjs';
import { REPO_ROOT } from './lib/evidence.mjs';

test('saved agent proof rechecks the local target once and preserves the static warning', t => {
  const dir = makeTempDir(t, 'mira-readback-');
  writeFileSync(join(dir, 'page.html'), '<p>Opening hours</p>');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [join(REPO_ROOT, '_tools/mira.mjs'), ...args, '--agent'], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, MIRA_REQUIRE_BROWSER: '0' },
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const saved = run('verify', 'page.html', '--receipt', 'web.json');
  assert.equal(saved.rechecked, true);
  assert.deepEqual(saved.warnings, ['Browser verification skipped.']);
  assert.deepEqual(saved, run('verify-receipt', 'web.json', 'page.html'));
  writePngFile(join(dir, 'art.png'), { width: 108, height: 135 });
  const print = run('verify-print', 'art.png', '--receipt', 'print.json');
  assert.equal(print.rechecked, true);
  assert.ok(print.coldReadRequired.length);
  assert.match(print.warnings[0], /cold read required/);
  assert.deepEqual(print, run('verify-receipt', 'print.json', 'art.png'));
});

test('an exclusive print receipt cannot replace the winner of a concurrent write', async t => {
  const dir = makeTempDir(t, 'mira-print-race-');
  const target = writePngFile(join(dir, 'art.png'), { width: 108, height: 135 });
  const receipt = join(dir, 'print.json');
  const proof = await verifyPrint(target);
  writeFileSync(receipt, 'first writer');
  assert.throws(() => writePrintReceipt(proof, receipt, { exclusive: true }), { code: 'EEXIST' });
  assert.equal(readFileSync(receipt, 'utf8'), 'first writer');
});

test('malformed file rows keep the complete failed recheck without throwing', t => {
  const { receiptPath: receipt } = makeDomReceiptForFile(makeTempDir(t, 'mira-bad-row-'), 'index.html');
  const { receipt: report } = verifyReceipt(receipt);
  report.files.push(null);
  Object.assign(report.summary, { filesChecked: 2, browserStatus: 'passed', browserErrors: 0, browserWarnings: 0 });
  writeReceipt(report, receipt);
  const result = verifyReceipt(receipt);
  assert.equal(result.ok, false);
  assert.equal(agentProof(result, { command: 'verify-receipt', receipt }), result);
});

test('static proof explicitly skips the browser and keeps warnings and missing receipts in full', t => {
  const dir = makeTempDir(t, 'mira-agent-');
  const target = join(dir, 'index.html'), receipt = join(dir, 'proof.json');
  writeFileSync(target, '<p>Opening hours</p>');
  const result = verifyStatic(target);
  const saved = writeReceipt(result, receipt);
  const opts = { command: 'verify', receipt };
  assert.deepEqual(agentProof(result, opts), {
    ok: true, mode: 'static', target, filesChecked: 1, browserStatus: 'skipped',
    receipt, sha256Prefix: saved.receiptSha256.slice(0, 16),
  });
  for (const path of [undefined, '', '  ', true]) {
    assert.equal(agentProof(result, { ...opts, receipt: path }), result);
  }
  const check = verifyReceipt(receipt);
  assert.ok(check.warnings.length);
  const recheck = { command: 'verify-receipt', receipt };
  assert.deepEqual(agentProof(check, recheck), {
    ...agentProof(result, opts), rechecked: true, warnings: ['Browser verification skipped.'],
  });
  check.warnings.push('Other warning');
  assert.equal(agentProof(check, recheck), check);
  writeFileSync(target, '<style>body { font-family: Inter, sans-serif; }</style><p>Opening hours</p>');
  const warning = verifyStatic(target);
  assert.ok(warning.ok && warning.staticFindings.length);
  writeReceipt(warning, receipt);
  assert.equal(agentProof(warning, opts), warning);
});

test('conflicting synthetic proof, incomplete checks and nested findings stay intact', t => {
  const { receiptPath: receipt } = makeDomReceiptForFile(makeTempDir(t, 'mira-agent-'), 'index.html');
  const result = verifyReceipt(receipt);
  const opts = { command: 'verify-receipt', receipt };
  assert.ok(result.ok);
  assert.equal(result.receipt.summary.browserStatus, 'skipped');
  assert.equal(agentProof(result, opts), result);
  const report = result.receipt;
  Object.assign(report.summary, { browserStatus: 'passed', browserErrors: 0, browserWarnings: 0 });
  writeReceipt(report, receipt);
  assert.equal(agentProof(verifyReceipt(receipt), opts).interactions, 0);
  for (const change of [
    r => r.warnings = ['warning'],
    r => r.failures = ['failure'],
    r => r.findings = [{ severity: 'warn' }],
    r => r.copyFindings.push({ severity: 'warn' }),
    r => r.browser.findings.push({ severity: 'info' }),
    r => r.summary.browserWarnings++,
    r => delete r.browser.schemes.dark[390],
    r => r.browser.interactiveChecks.failed++,
    r => r.browser.schemes.light[320].errors.push('error'),
    r => r.browser.schemes.light[320].height = 1,
    r => r.browser.schemes.light[320].samples = 0,
    r => r.browser.schemes.light[320].minTextRatio = 1,
    r => r.browser.schemes.light[320].minUiRatio = 22,
    r => r.browser.schemes.light[320].focusExpected = 2,
    r => r.ok = false,
  ]) {
    const copy = structuredClone(report);
    change(copy);
    writeReceipt(copy, receipt);
    const check = verifyReceipt(receipt);
    assert.equal(agentProof(check, opts), check, String(change));
    assert.equal(agentProof(check.receipt, { command: 'verify', receipt }), check.receipt, String(change));
  }
});

test('raster keeps cold-read requirements and its recheck warning', async t => {
  const dir = makeTempDir(t, 'mira-agent-');
  const target = writePngFile(join(dir, 'art.png'), { width: 108, height: 135 });
  const result = await verifyPrint(target);
  const receipt = join(dir, 'print.json');
  writePrintReceipt(result, receipt);
  const proof = agentProof(result, { command: 'verify-print', receipt });
  assert.equal(proof.receipt, receipt);
  assert.deepEqual(proof.coldReadRequired, result.coldReadRequired);
  assert.deepEqual(proof.dimensions, result.dimensions);
  const check = verifyPrintReceipt(receipt);
  assert.ok(check.ok && check.warnings.length);
  assert.deepEqual(agentProof(check, { command: 'verify-receipt', receipt }), {
    ...proof, rechecked: true, warnings: check.warnings,
  });
  check.warnings.push('Unexpected warning');
  assert.equal(agentProof(check, { command: 'verify-receipt', receipt }), check);
});

test('compact proof includes focus and motion evidence and both sides of stale file changes', t => {
  const dir = makeTempDir(t, 'mira-focus-');
  const { receiptPath: receipt } = makeDomReceiptForFile(dir, 'page.html');
  const report = verifyReceipt(receipt).receipt;
  Object.assign(report.summary, { browserStatus: 'passed', browserErrors: 0, browserWarnings: 0 });
  Object.assign(report.browser.schemes.dark[390], { focusChecked: 2, focusExpected: 2, minFocusRatio: 4 });
  writeReceipt(report, receipt);
  const opts = { command: 'verify-receipt', receipt };
  const proof = agentProof(verifyReceipt(receipt), opts);
  assert.equal(proof.verifiedAt, report.verifiedAt);
  assert.equal(proof.focusChecked, 2);
  assert.equal(proof.focusExpected, 2);
  assert.equal(proof.reducedMotionVisible, true);
  assert.equal(proof.cssStrip320OverflowPx, 0);
  writeFileSync(report.target, '<p>Updated hours</p>');
  const stale = agentProof(verifyReceipt(receipt), opts);
  assert.equal(stale.ok, false);
  assert.deepEqual(stale.recorded, report.files);
  assert.notEqual(stale.unmatched[0].sha256, stale.recorded[0].sha256);
  assert.deepEqual(stale.priorOnly, {
    mode: 'full', filesChecked: 1, sha256Prefix: proof.sha256Prefix, schemes: ['light', 'dark'],
    widths: [320, 390, 768, 1440], interactions: 0, focusChecked: 2, focusExpected: 2,
    reducedMotionVisible: true, cssStrip320OverflowPx: 0, maxOverflowPx: 0,
  });
  assert.equal(stale.rechecked, undefined);
  assert.equal(stale.browserStatus, undefined);
});

const browser = await hasBrowser();
test('real browser coverage includes actual interactions, schemes and a distinct receipt recheck', { skip: !browser }, async t => {
  const dir = makeTempDir(t, 'mira-agent-');
  const target = join(dir, 'index.html'), receipt = join(dir, 'proof.json');
  writeFileSync(target, `<style>summary { display:block; background:black; color:white; padding:16px }
    summary:focus-visible { outline:3px solid black; outline-offset:3px }</style>
    <p>Opening hours</p><details><summary>Monday</summary>Noon</details>`);
  let baselineSha256;
  for (const scheme of ['both', 'dark']) {
    const result = await verifyTarget(target, { requireBrowser: true, scheme, baseline: baselineSha256 && receipt });
    assert.ok(result.ok, JSON.stringify(result.browser.findings));
    writeReceipt(result, receipt);
    const proof = agentProof(result, { command: 'verify', receipt });
    assert.deepEqual(proof.schemes, scheme === 'both' ? ['light', 'dark'] : ['dark']);
    assert.deepEqual(proof.widths, [320, 390, 768, 1440]);
    assert.equal(proof.interactions, proof.schemes.length * 4);
    assert.equal(proof.browserStatus, 'passed');
    assert.equal(proof.maxOverflowPx, 0);
    const views = Object.values(result.browser.schemes).flatMap(group => Object.values(group));
    for (const key of ['minTextRatio', 'minLargeTextRatio', 'minUiRatio', 'minFocusRatio']) {
      const readings = views.map(v => v[key]).filter(Number.isFinite);
      assert.equal(proof[key], readings.length ? Math.min(...readings) : null);
    }
    assert.equal(proof.mode, 'full');
    assert.equal(proof.baselineSha256, baselineSha256);
    baselineSha256 = result.receiptSha256;
    const check = verifyReceipt(receipt);
    assert.deepEqual(agentProof(check, { command: 'verify-receipt', receipt }), { ...proof, rechecked: true });
  }
  writeFileSync(target, '<p>Updated hours</p>');
  const changed = verifyReceipt(receipt);
  assert.equal(changed.ok, false);
  const stale = agentProof(changed, { command: 'verify-receipt', receipt });
  assert.equal(stale.ok, false);
  assert.deepEqual(stale.failures, changed.failures);
  assert.equal(stale.receipt, receipt);
  assert.equal(stale.priorOnly.sha256Prefix, baselineSha256.slice(0, 16));
  assert.equal(stale.priorOnly.interactions, changed.receipt.browser.interactiveChecks.passed);
  assert.equal(stale.priorOnly.ok, undefined);
  assert.deepEqual(stale.unmatched, changed.checkedFiles.filter(f => !f.matched));
  assert.ok(JSON.stringify(stale).length < JSON.stringify(changed).length / 4);
  const tampered = { ...changed, failures: ['Receipt integrity check failed.', ...changed.failures] };
  assert.equal(agentProof(tampered, { command: 'verify-receipt', receipt }), tampered);
});

test('HTML print preserves rerun settings and required text', { skip: !browser }, async t => {
  const dir = makeTempDir(t, 'mira-agent-');
  const target = join(dir, 'art.html'), receipt = join(dir, 'print.json');
  writeFileSync(target, '<style>body {margin:72px;color:black;background:white} h1 {font-size:96px}</style><h1>Late Vinyl Night</h1>');
  const result = await verifyPrint(target, { safeMargin: 48, requireText: ['Vinyl'] });
  assert.ok(result.ok, JSON.stringify(result.findings));
  writePrintReceipt(result, receipt);
  const proof = agentProof(result, { command: 'verify-print', receipt });
  assert.equal(proof.receipt, receipt);
  assert.deepEqual(proof.dimensions, result.dimensions);
  assert.deepEqual(proof.requireText, ['Vinyl']);
  const check = verifyPrintReceipt(receipt);
  assert.deepEqual(agentProof(check, { command: 'verify-receipt', receipt }), { ...proof, rechecked: true });
});
