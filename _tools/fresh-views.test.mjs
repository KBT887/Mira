import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildPolishPacket, checkPolish, composeViewportSheet } from './lib/craft-polish.mjs';
import { checkFinalGate } from './lib/final-gate.mjs';
import { makeTempDir, makeCompleteHeavyJob, addPairedViews, makeValidDomPolish } from './phase4-fixture.mjs';

function setup(t) {
  const dir = makeTempDir(t, 'mira-fresh-');
  const { job } = makeCompleteHeavyJob(t, dir);
  addPairedViews(job, dir);
  const { polish, mobilePng, desktopPng } = makeValidDomPolish(dir);
  job.creation.polish = polish;
  const winner = job.finalGate.directions[0].renderPaths;
  polish.beforeRenderPaths = winner.slice(-2);
  return { dir, job, polish, winner, mobilePng, desktopPng };
}

test('fixes require new pixels in at least one winner view', t => {
  const { dir, job, polish, desktopPng } = setup(t);
  assert.equal(checkPolish(job).ok, true);
  const copy = path.join(dir, 'copy.png');
  fs.copyFileSync(polish.beforeRenderPaths[0], copy);
  polish.inspectedViews = [copy, desktopPng];
  assert.equal(checkPolish(job).ok, true);
  polish.inspectedViews[1] = polish.beforeRenderPaths[1];
  assert.equal(checkPolish(job).ok, false);
});

test('a copied unselected view cannot prove the winner', t => {
  const { dir, job, polish } = setup(t);
  const copy = path.join(dir, 'copy.png');
  fs.copyFileSync(job.finalGate.directions[2].renderPaths.at(-1), copy);
  polish.inspectedViews[1] = copy;
  assert.equal(checkPolish(job).ok, false);
});

for (const gate of ['polish', 'final']) {
  for (const sheetProof of [false, true]) test(gate + (sheetProof ? ' rejects renamed compositions' : ' accepts bed-sheet filenames'), t => {
    const { dir, job, polish, winner, mobilePng } = setup(t);
    const paths = gate === 'polish' ? polish.inspectedViews : winner;
    const check = () => gate === 'polish' ? checkPolish(job) : checkFinalGate(job, { requirePairedViews: true });
    if (sheetProof) {
      const sheet = path.join(dir, 'desktop.png');
      composeViewportSheet(mobilePng, mobilePng, sheet, { gap: 200 });
      paths[paths.length - 1] = sheet;
    } else {
      const named = path.join(dir, 'bed-sheet-390.png');
      fs.copyFileSync(paths.at(-2), named);
      paths[paths.length - 2] = named;
    }
    assert.equal(check().ok, !sheetProof);
  });
}

test('new jobs still need paired captures if the nested polish record goes missing', t => {
  const { job } = setup(t);
  job.workflowVersion = 4;
  delete job.creation.polish;
  job.finalGate.directions[0].renderPaths.pop();
  assert.equal(checkFinalGate(job).ok, false);
});

test('the selected source pair cannot prove fixes when beforeRenderPaths is omitted', t => {
  const { job, polish } = setup(t);
  polish.inspectedViews = polish.beforeRenderPaths;
  delete polish.beforeRenderPaths;
  assert.equal(checkPolish(job).ok, false);
});

test('polish and its packet match the selection gate on mixed-case winner IDs', t => {
  const { job, polish, winner } = setup(t);
  job.finalGate.selection.selectedIds = ['a'];
  delete polish.beforeRenderPaths;
  polish.inspectedViews = winner.slice(-2);
  polish.defectsFound = [];
  polish.cleanEvidence = 'Door lettering and hours are crisp at 390px and 1440px.';
  assert.equal(checkFinalGate(job, { requireSelection: true, requirePairedViews: true }).ok, true);
  assert.deepEqual(buildPolishPacket(job).beforeRenderPaths, winner);
  assert.equal(checkPolish(job).ok, true);
  polish.inspectedViews = job.finalGate.directions[2].renderPaths.slice(-2);
  assert.equal(checkPolish(job).ok, false);
});
