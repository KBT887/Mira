import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNextStep } from './lib/director.mjs';
import { sealReview } from './proof-fixture.mjs';
import { addPairedViews, makeCompleteHeavyJob, makeTempDir, makeValidDomPolish } from './phase4-fixture.mjs';

test('required winner polish enforces paired Stage 6 renders before selection', (t) => {
  const dir = makeTempDir(t, 'mira-director-paired-');
  const { job } = makeCompleteHeavyJob(t, dir);
  const ready = computeNextStep(job);
  assert.equal(ready.state, 'READY_TO_PRESENT', ready.blockers.join('\n'));

  job.creation.polish = { required: true, passesUsed: 0, verdict: 'pending' };
  const missingPairs = computeNextStep(job);
  assert.equal(missingPairs.state, 'FINAL_GATE');
  assert.equal(missingPairs.owner, 'independent-judge');
  assert.match(missingPairs.blockers.join('\n'), /pair/i);
  assert.match(missingPairs.command, /--require-paired-views/);

  addPairedViews(job, dir);
  assert.equal(computeNextStep(job).state, 'WINNER_POLISH');
});

for (const scope of ['heavy', 'light']) {
  test(`a failed second winner polish pass escalates ${scope} jobs`, (t) => {
    const dir = makeTempDir(t, 'mira-director-cap-');
    const { job } = makeCompleteHeavyJob(t, dir);
    job.scope = scope;
    job.review.observations.scope = 'Reviewed the repair against the agreed scope.';
    addPairedViews(job, dir);
    const { polish } = makeValidDomPolish(dir);

    job.creation.polish = { ...polish, passesUsed: 1, verdict: 'fail' };
    assert.equal(computeNextStep(job).state, 'WINNER_POLISH');

    job.creation.polish.passesUsed = 2;
    const exhausted = computeNextStep(job);
    assert.equal(exhausted.state, 'ESCALATE_HUMAN');
    assert.equal(exhausted.owner, 'human');
    assert.match(exhausted.blockers.join('\n'), /verdict/);

    job.creation.polish.verdict = 'pass';
    sealReview(job);
    const ready = computeNextStep(job);
    assert.equal(ready.state, 'READY_TO_PRESENT', ready.blockers.join('\n'));
  });
}

test('completed tweaks advance even with a required polish record', (t) => {
  const dir = makeTempDir(t, 'mira-director-tweak-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.scope = 'tweak';
  job.direction.defectScope = 'Repair heading alignment';
  job.review.observations.scope = 'The heading aligns with the existing content.';
  sealReview(job);
  const ready = computeNextStep(job);
  assert.equal(ready.state, 'READY_TO_PRESENT', ready.blockers.join('\n'));

  job.creation.polish = { required: true, passesUsed: 2, verdict: 'fail' };
  const after = computeNextStep(job);
  assert.equal(after.state, 'READY_TO_PRESENT', after.blockers.join('\n'));
});

test('selected heavy work builds only the winner before polish and during creation fixes', (t) => {
  const dir = makeTempDir(t, 'mira-director-unbuilt-');
  const { job } = makeCompleteHeavyJob(t, dir);
  addPairedViews(job, dir);

  delete job.creation.targetFiles;
  delete job.creation.receiptPath;
  const unbuilt = computeNextStep(job, { requirePolish: true });
  assert.equal(unbuilt.state, 'ANCHOR_BREAK_AND_CREATE');
  assert.match(unbuilt.action, /selected winner/i);
  assert.match(unbuilt.requiredInputs.join(' '), /creation\.targetFiles/);
  assert.match(unbuilt.command, /--require-polish/);
  assert.doesNotMatch(JSON.stringify(unbuilt.hostHint), /archetype|A, B, and C/);

  job.creation.polish = { required: true };
  assert.equal(computeNextStep(job).state, 'ANCHOR_BREAK_AND_CREATE');

  const { job: built } = makeCompleteHeavyJob(t, dir);
  addPairedViews(built, dir);
  built.creation.polish = makeValidDomPolish(dir).polish;
  delete built.creation.receiptPath;
  const missingReceipt = computeNextStep(built);
  assert.equal(missingReceipt.state, 'ANCHOR_BREAK_AND_CREATE');
  assert.match(missingReceipt.action, /selected winner/i);
});

test('required polish waits for the light repair and gives lane-specific capture instructions', (t) => {
  const dir = makeTempDir(t, 'mira-director-repair-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.scope = 'light';
  job.finalGate = {};
  const targets = job.creation.targetFiles;
  delete job.creation.targetFiles;
  job.creation.polish = { required: true };
  assert.equal(computeNextStep(job).state, 'APPLY_REPAIR');

  job.creation.targetFiles = targets;
  delete job.creation.polish;
  for (const [id, views] of [
    ['web', /390px.*1440px/],
    ['mobile', /320px.*390px.*phone/i],
    ['print', /full-resolution.*thumbnail/i],
  ]) {
    job.director.id = id;
    const next = computeNextStep(job, { requirePolish: true });
    assert.equal(next.state, 'WINNER_POLISH', next.blockers.join('\n'));
    assert.match(next.action, views);
    assert.match(next.requiredInputs.join(' '), /creation\.polish\.artifactPath/);
  }
});
