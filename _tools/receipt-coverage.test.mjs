import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { checkCreation, checkReview } from './lib/gates.mjs';
import { checkFinalGate } from './lib/final-gate.mjs';
import { verifyPrint, writePrintReceipt } from './lib/print-verify.mjs';
import { verifyReceipt, verifyStatic, writeReceipt } from './lib/verify.mjs';
import { addPairedViews, execCli, makeCompleteHeavyJob, makeTempDir, makeValidDomPolish, writePngFile } from './phase4-fixture.mjs';

test('init-job starts winner polish for new builds and leaves tweaks alone', () => {
  for (const brief of ['A landing page for an accounting app', 'Polish the existing dashboard', 'Fix only the spacing in this article']) {
    const job = JSON.parse(execCli(['init-job', brief]).stdout);
    assert.equal(job.creation.polish?.required, job.scope === 'tweak' ? undefined : true);
  }
});

test('a valid diagnostic receipt cannot certify a finished job or direction', t => {
  const dir = makeTempDir(t, 'mira-schemes-');
  const { job, site, comps } = makeCompleteHeavyJob(t, dir);
  assert.equal(checkCreation(job).ok, true);
  for (const { receiptPath, targetFiles } of [site, comps[0]]) {
    const receipt = JSON.parse(fs.readFileSync(receiptPath));
    delete receipt.browser.schemes.dark;
    receipt.browser.requestedScheme = 'light';
    writeReceipt(receipt, receiptPath);
    assert.equal(verifyReceipt(receiptPath, targetFiles, { requireBrowser: true }).ok, true);
    assert.match(verifyReceipt(receiptPath, targetFiles, { requireBothSchemes: true }).failures.join(' '), /both/i);
    assert.equal(checkCreation(job).ok, false);
    assert.equal(checkReview(job).ok, false);
  }
  assert.equal(checkFinalGate(job).ok, false);
});

test('creation validates malformed and partial polish, including the required flag', t => {
  const dir = makeTempDir(t, 'mira-partial-');
  const { job } = makeCompleteHeavyJob(t, dir);
  assert.equal(checkCreation(job).ok, true);
  for (const polish of [null, [], false, { required: 'true' }, { passesUsed: -1 }, { passesUsed: '2' },
    { defectsFound: [{}] }, { checklist: {} }, { keepsPreserved: false }]) {
    job.creation.polish = polish;
    assert.match(checkCreation(job).failures.join(' '), /polish/i, JSON.stringify(polish));
  }
  job.creation.polish = makeValidDomPolish(dir).polish;
  assert.match(checkCreation(job).failures.join(' '), /paired/i);
  addPairedViews(job, dir);
  assert.equal(checkCreation(job).ok, true);
  job.creation.polish.required = 'true';
  assert.match(checkCreation(job).failures.join(' '), /required/i);
});

test('decorative number detection covers en and em dashes', t => {
  const file = path.join(makeTempDir(t, 'mira-dashes-'), 'index.html');
  fs.writeFileSync(file, '<span>01 \u2014</span><span>02 \u2013</span><span>03 -</span>');
  assert.equal(verifyStatic(file).staticFindings.filter(f => f.rule === 'decorative_section_numbers').length, 3);
});

test('strict review and next cannot ignore missing winner evidence', t => {
  const dir = makeTempDir(t, 'mira-strict-');
  const { job } = makeCompleteHeavyJob(t, dir);
  addPairedViews(job, dir);
  const file = path.join(dir, 'job.json');
  fs.writeFileSync(file, JSON.stringify(job));
  assert.equal(execCli(['check-review', file, '--require-polish']).status, 1);
  assert.equal(JSON.parse(execCli(['next', file, '--require-polish']).stdout).state, 'WINNER_POLISH');
  for (const command of ['check-review', 'next']) assert.equal(execCli([command, file, '--typo']).status, 2);
  const template = JSON.parse(execCli(['init-job', job.brief]).stdout);
  const current = { ...template, ...job };
  current.creation.polish = { required: false };
  assert.match(checkReview(current).failures.join(' '), /polish/);
  delete current.creation.polish;
  assert.match(checkReview(current).failures.join(' '), /polish/);
});

test('a verified artwork target uses print proof in creation', async t => {
  const dir = makeTempDir(t, 'mira-art-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.scope = 'light';
  job.medium = job.director.id = 'print';
  job.director.proofLane = 'raster';
  job.brief = 'Polish the existing poster for a neighbourhood vinyl bar';
  job.creation.targetFiles = writePngFile(path.join(dir, 'art.png'), { width: 1080, height: 1350 });
  writePrintReceipt(await verifyPrint(job.creation.targetFiles), job.creation.receiptPath);
  const result = checkCreation(job);
  assert.equal(result.ok, true, result.failures.join(' '));
});
