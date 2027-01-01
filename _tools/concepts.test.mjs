import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sealReview } from './proof-fixture.mjs';
import { buildPolishPacket, checkPolish } from './lib/craft-polish.mjs';
import { checkConcepts } from './lib/concepts.mjs';
import { checkCreation, checkDirection, checkReview } from './lib/gates.mjs';
import { buildDirectorPacket, checkTally, computeNextStep } from './lib/director.mjs';
import { checkDivergence } from './lib/divergence.mjs';
import { buildFinalGatePacket, checkFinalGate } from './lib/final-gate.mjs';
import { writePngFile, addPairedViews, execCli, makeCompleteHeavyJob, makeDirectedJob, makeTempDir, makeValidDomPolish } from './phase4-fixture.mjs';

const prompt = 'Build a mobile website for a fictional chocolate shop where I can pick a mix, edit the box and see the price.';

function research(job = makeDirectedJob()) {
  job.workflowVersion = 5;
  delete job.direction.thesis;
  delete job.direction.swapTestPassed;
  delete job.direction.paletteOrigin;
  return job;
}

function run(t, command, job, ...args) {
  const file = path.join(makeTempDir(t, 'mira-ideas-'), 'job.json');
  fs.writeFileSync(file, JSON.stringify(job));
  return execCli([command, file, ...args]);
}

function readPacket(t, job) {
  const packet = run(t, 'concept-packet', job);
  assert.equal(packet.status, 0, packet.stderr);
  return JSON.parse(packet.stdout);
}

function explore(t, job) {
  const { packetId, lockedName } = readPacket(t, job);
  const studies = [
    ['Turn the visit into a walk through the neighbourhood.', 'A street photograph opens into the room', 'Follow the route and listen at the door'],
    ['Let the guest programme the evening like a radio host.', 'The sleeve of the record currently playing', 'Queue a set and check the time it starts'],
    ['Plan a tasting through pairings chosen by the bartender.', 'A sketch of each drink beside its ingredients', 'Compare two flights and save the pairing'],
  ];
  for (const [i, slot] of job.finalGate.directions.entries()) {
    const [thesis, visualDevice, experience] = studies[i];
    slot.thesis = thesis;
    slot.concept = {
      contextId: 'session-' + i, packetId, brandName: lockedName || (job.creation.isNewBrand ? ['Corner', 'Relay', 'Garnish'][i] : ''),
      visualDevice, experience, paletteOrigin: 'Paint from the original sign', swapTestPassed: true,
    };
    if (job.workflowVersion >= 9) slot.concept.composition = [
      'The doorway frames the time and opens to reveal the queue.',
      'Sleeve spines widen into tracks with the playing title at full scale.',
      'Two glass profiles set the columns and line up shared ingredients.',
    ][i];
  }
  job.finalGate.proposalReview = {
    contextId: 'critic', proposalId: checkConcepts(job).proposalId,
    pairs: [
      { ids: ['A', 'B'], distinct: true, evidence: 'Walk a photographed route versus queueing music from a sleeve.' },
      { ids: ['A', 'C'], distinct: true, evidence: 'Visit a street by ear versus comparing illustrated flights.' },
      { ids: ['B', 'C'], distinct: true, evidence: 'Schedule a record versus saving an ingredient pairing.' },
    ],
  };
  if (job.workflowVersion >= 9) job.finalGate.proposalReview.originality = [
    { id: 'A', original: true, evidence: 'A live doorway replaces the venue banner and shows how long the line is.' },
    { id: 'B', original: true, evidence: 'The expanding spines make set lengths comparable before opening a playlist.' },
    { id: 'C', original: true, evidence: 'Aligned glass profiles expose the common base usually buried in menu notes.' },
  ];
  return job;
}

test('v12 starts at the smallest size and reopens proposals from v11', t => {
  const job = explore(t, { ...research(), workflowVersion: 11 });
  const before = readPacket(t, job);
  job.workflowVersion = 12;
  const after = readPacket(t, job);
  assert.notEqual(after.packetId, before.packetId);
  assert.match(after.designTest, /smallest size/);
  assert.match(checkConcepts(job).failures.join(' '), /packetId/);
  explore(t, job);
  assert.deepEqual(checkConcepts(job).failures, []);
});

test('v11 starts from the deciding moment and invalidates earlier proposals', t => {
  const job = explore(t, { ...research(), workflowVersion: 10 });
  const before = readPacket(t, job);
  job.workflowVersion = 11;
  const packet = readPacket(t, job);
  assert.notEqual(packet.packetId, before.packetId);
  assert.match(packet.designTest, /^Start with the mistake/);
  assert.match(packet.designTest, /Change one selection or fact/);
  assert.match(checkConcepts(job).failures.join(' '), /packetId/);
  explore(t, job);
  assert.equal(checkConcepts(job).ok, true);
});

test('v11 keeps invalid decision references and static explanations out of blind packets', () => {
  const job = { ...research(), workflowVersion: 11 };
  const slot = job.finalGate.directions[0];
  const secret = 'Earlier reviewer wanted the second pitch';
  slot.staticReason = secret;
  for (const value of [{ pitch: secret }, secret, path.resolve('not-submitted.png')]) {
    slot.decisionPath = value;
    assert.equal(buildFinalGatePacket(job).directions[0].decisionPath, undefined);
  }
  slot.decisionPath = { pitch: secret };
  slot.renderPaths = [slot.decisionPath];
  assert.ok(!JSON.stringify(buildFinalGatePacket(job)).includes(secret));
  assert.match(buildFinalGatePacket(job).decisionCheck, /Reject interactive work/);
  assert.match(buildFinalGatePacket(job).decisionCheck, /firstRead.signature/);
});

test('v9 explores multiple openings privately and carries only the selected composition to polish', t => {
  const job = research();
  job.workflowVersion = 8;
  const old = readPacket(t, job);
  job.workflowVersion = 9;
  const packet = readPacket(t, job);
  assert.notEqual(packet.packetId, old.packetId);
  assert.equal(packet.proposalsPerWorker, 1);
  assert.match(packet.designTest, /three different openings/);
  assert.match(packet.return, /concept.composition/);
  explore(t, job);
  const [a, b] = job.finalGate.directions;
  job.finalGate.selection = { mode: 'pick', selectedIds: ['a'] };
  assert.equal(checkConcepts(job).ok, true);
  assert.deepEqual(readPacket(t, job), packet);
  assert.doesNotMatch(JSON.stringify(buildFinalGatePacket(job)), /doorway frames|live doorway/);
  const polish = buildPolishPacket(job);
  assert.equal(polish.selectedIdeas[0].composition, a.concept.composition);
  assert.ok(!JSON.stringify(polish).includes(b.concept.composition));
  b.concept.composition = 'The next sleeve expands over the timetable.';
  assert.match(checkConcepts(job).failures.join(' '), /proposalId/);
  b.concept.composition = a.concept.composition.toUpperCase();
  assert.match(checkConcepts(job).failures.join(' '), /repeats composition/);
  delete b.concept.composition;
  assert.match(checkConcepts(job).failures.join(' '), /concrete composition/);
});

test('v10 repairs with a previous selection do not request a blind first read', () => {
  const job = research();
  job.workflowVersion = 10;
  job.finalGate.selection = { selectedIds: ['A'] };
  job.finalGate.directions[0].firstRead = { cue: 'Earlier selection' };
  for (const scope of ['light', 'tweak']) {
    const packet = buildPolishPacket({ ...job, scope });
    assert.equal(packet.clarityCheck, undefined);
    assert.ok(!('firstRead' in packet.selectedIdeas[0]));
  }
});

test('v9 needs independent originality evidence for every idea even when all pairs differ', t => {
  const job = research();
  job.workflowVersion = 9;
  explore(t, job);
  const review = job.finalGate.proposalReview;
  const [a, b, c] = review.originality;
  for (const rows of [undefined, [a, b], [a, b, b], [a, b, c, a], [a, b, null],
    [a, b, { ...c, original: false }], [a, b, { ...c, evidence: a.evidence }],
    [a, b, { ...c, evidence: 'Looks nice' }]]) {
    review.originality = rows;
    assert.match(checkConcepts(job).failures.join(' '), /originality/);
    assert.equal(computeNextStep(job).state, 'INDEPENDENT_CONCEPTS');
  }
  review.originality = [b, c, a];
  assert.equal(checkConcepts(job).ok, true);
});

test('v9 keeps passing concepts and sends a complete set to the critic', t => {
  const job = explore(t, { ...research(), workflowVersion: 9 });
  const review = job.finalGate.proposalReview;
  review.originality[1].original = false;
  const step = computeNextStep(job);
  assert.match(step.command, /check-concepts/);
  assert.match(step.blockers.join(' '), /Rework B/);
  assert.doesNotMatch(step.action, /three fresh contexts/);
  job.finalGate.directions[1].concept.composition = job.finalGate.directions[0].concept.composition;
  const retry = computeNextStep(job);
  assert.match(retry.action, /only.*failing/i);
  assert.match(retry.blockers.join(' '), /Concept 2.*B.*repeats composition/);
});

test('v9 originality guidance also applies to static work', t => {
  const job = research();
  job.workflowVersion = 9;
  job.brief = 'Design a jazz poster for a vinyl listening bar.';
  job.medium = 'print';
  assert.doesNotMatch(readPacket(t, job).designTest, /obvious screen|Preserve familiar controls\./i);
});

test('v9 keeps numbered repeats and palette text out of originality evidence', t => {
  const job = explore(t, { ...research(), workflowVersion: 9 });
  const rows = job.finalGate.proposalReview.originality;
  rows.forEach((row, i) => { row.evidence = 'It differs from the familiar category solution ' + i; });
  assert.equal(checkConcepts(job).ok, false);
  explore(t, job);
  job.finalGate.proposalReview.originality[0].evidence = job.finalGate.directions[0].concept.paletteOrigin;
  assert.equal(checkConcepts(job).ok, false);
});

test('v9 cannot substitute the pitch or a pair comparison for an independent category comparison', t => {
  const job = explore(t, { ...research(), workflowVersion: 9 });
  const review = job.finalGate.proposalReview;
  for (const text of [job.finalGate.directions[0].concept.composition, review.pairs[0].evidence]) {
    review.originality[0].evidence = text.toUpperCase();
    assert.match(checkConcepts(job).failures.join(' '), /originality/);
  }
});

test('a separate critic checks all proposal pairs before the probe, even with unique wording', t => {
  const job = explore(t, research());
  const review = job.finalGate.proposalReview;
  delete job.finalGate.proposalReview;
  assert.equal(computeNextStep(job).state, 'INDEPENDENT_CONCEPTS');
  job.finalGate.proposalReview = review;
  review.contextId = 'SESSION-0';
  assert.equal(checkConcepts(job).ok, false);
  review.contextId = 'critic';
  review.pairs[1].distinct = false;
  assert.equal(checkConcepts(job).ok, false);
  review.pairs[1].distinct = true;
  assert.equal(checkConcepts(job).ok, true);
  job.finalGate.directions[1].concept.experience = 'Stroll down the street and hear music on the doorstep';
  assert.equal(checkConcepts(job).ok, false);
  review.proposalId = checkConcepts(job).proposalId;
  review.pairs.pop();
  assert.equal(checkConcepts(job).ok, false);
});

test('instructions to preserve naming override identity work', t => {
  const job = research();
  for (const clause of ['Do not rename it', 'Without renaming it', 'Keep the naming', 'Don’t rename us', 'No naming changes', 'No need to rename it', "We won't rename it", 'You cannot rename it', 'Do not change the naming']) {
    job.brief = 'Rebrand the website and identity of our Toronto chocolate shop. ' + clause;
    assert.equal(readPacket(t, job).newName, false, clause);
  }
  job.creation.isNewBrand = true;
  for (const clause of ['Keep the supplied brand name', 'Keep the shop name', 'Do not change the name']) {
    job.brief = 'Build a website for a fictional tea shop. ' + clause;
    assert.equal(readPacket(t, job).newName, false, clause);
  }
  job.brief = 'Rename our Toronto chocolate shop and redesign its website.';
  assert.equal(readPacket(t, job).newName, true);
});

test('naming a navigation item or product is separate from naming the business', t => {
  const job = research();
  job.brief = 'Redesign our Toronto chocolate shop website. Rename the Menu tab to Shop.';
  assert.equal(readPacket(t, job).newName, false);
  job.brief = 'Redesign our Toronto chocolate shop website. Rename our shop. Do not rename the products.';
  assert.equal(readPacket(t, job).newName, true);
});

test('missing names and naming preferences still permit new names', t => {
  const job = research();
  job.creation.isNewBrand = true;
  for (const clause of ['We do not have a name', 'It has no name yet', 'Do not use a generic name']) {
    job.brief = 'Build a website for a fictional tea shop. ' + clause;
    assert.equal(readPacket(t, job).newName, true, clause);
  }
  job.brief = "Redesign our tea shop website. We don't like the name. Rename our shop.";
  assert.equal(readPacket(t, job).newName, true);
});

test('the object of a rename instruction matters even with a page qualifier', t => {
  const job = research();
  job.creation.isNewBrand = true;
  job.brief = 'Build a website for a fictional tea shop. Do not rename it on any page.';
  assert.equal(readPacket(t, job).newName, false);
  job.brief = 'Redesign our tea shop website. Rename the Menu section to Shop.';
  assert.equal(readPacket(t, job).newName, false);
});

test('a shared prohibition protects both business and interface names', t => {
  const job = research();
  job.creation.isNewBrand = true;
  job.brief = 'Build a website for a fictional tea shop. Do not rename the business or pages.';
  assert.equal(readPacket(t, job).newName, false);
});

test('a fictional shop gets brand craft checks without a predetermined identity', () => {
  const job = JSON.parse(execCli(['init-job', prompt]).stdout);
  assert.equal(job.creation.isNewBrand, true);
  assert.equal(job.industry, 'ecommerce');
  assert.equal(job.workflowVersion, 13);
  assert.deepEqual(job.finalGate.directions[0].firstRead, { cue: '', meaning: '', signature: '', focus: '', contrast: '' });
  assert.deepEqual(job.finalGate.proposalReview.originality, []);
  assert.equal(job.finalGate.directions[0].concept.composition, '');
  assert.equal(job.director.probe, undefined);
  assert.equal(job.review.looksMachineMade, null);
  assert.equal(job.direction.thesis, undefined);
  assert.equal(job.direction.paletteOrigin, undefined);
  assert.equal(job.creation.polish.required, true);
});

test('new heavy jobs can finish research before inventing a shared thesis or palette', () => {
  const job = research();
  assert.deepEqual(checkDirection(job).failures, []);
  assert.equal(computeNextStep(job).state, 'INDEPENDENT_CONCEPTS');
  job.direction.thesis = 'Give every direction the same invented visual metaphor.';
  assert.equal(checkDirection(job).ok, false);
});

test('three different layouts and interaction flows alone cannot certify three ideas', t => {
  const { job } = makeCompleteHeavyJob(t, makeTempDir(t, 'mira-concepts-'));
  assert.equal(checkDivergence(job).ok, true);
  research(job);
  assert.match(checkDivergence(job).failures.join(' '), /concept/i);
});

test('one neutral worker packet carries supplied constraints but no probe, sibling or designer decisions', t => {
  const job = research();
  const d = job.direction;
  d.intake.lockedName = 'Needle';
  assert.equal(run(t, 'concept-packet', job).status, 2, 'invented name has no source');
  d.intake.lockedFacts.push('Owner confirmed Needle and the green sign.');
  d.intake.inspirationalRefs.push('private motif');
  d.sources[0].observation = 'private motif from the creative director';
  job.director.overlay.nicheLaws.push('private motif');
  job.director.probe.path = 'private motif';
  job.creation.logo = { path: 'private motif' };
  job.finalGate.directions[1].thesis = 'private motif';
  const file = path.join(makeTempDir(t, 'mira-brief-'), 'packet.json');
  assert.equal(run(t, 'concept-packet', job, '--out', file).status, 0);
  const packet = JSON.parse(fs.readFileSync(file));
  assert.equal(packet.brief, job.brief);
  assert.equal(packet.lockedName, 'Needle');
  assert.deepEqual(packet.lockedFacts, d.intake.lockedFacts);
  assert.deepEqual(packet.lockedAssets, d.intake.lockedAssets);
  assert.doesNotMatch(JSON.stringify(packet), /private motif/);
  assert.equal(run(t, 'concept-packet', job, '--out', file).status, 1);
  d.intake.blockingGaps.push('Confirm official opening hours');
  assert.equal(run(t, 'concept-packet', job).status, 2);
  assert.equal(computeNextStep(job).state, 'BLOCKED_INTAKE');
});

test('direct packet commands cannot skip intake or the three independent proposals', t => {
  const job = research();
  assert.equal(run(t, 'director-packet', job).status, 2);
  job.brief = 'Make it pop.';
  assert.equal(run(t, 'concept-packet', job).status, 2);
  job.brief = 'Build a website for a fictional record shop';
  job.creation.isNewBrand = true;
  job.direction.intake.lockedAssets = ['Original shop logo.svg'];
  job.direction.intake.lockedMark = 'Original shop logo.svg';
  assert.equal(readPacket(t, job).newMark, false);
  assert.equal(checkCreation(job).failures.some(f => /16px/.test(f)), false);
  job.direction.intake.lockedAssets = ['The real storefront photo'];
  assert.equal(run(t, 'concept-packet', job).status, 2, 'a locked mark must cite the supplied asset');
  job.direction.intake.lockedMark = '';
  assert.equal(readPacket(t, job).newMark, true);
  job.direction.intake.lockedAssets.push('No logo supplied', 'Photo of the mark left by the fryer basket');
  assert.equal(readPacket(t, job).newMark, true);
  assert.match(checkCreation(job).failures.join(' '), /16px/);
  job.direction.intake.lockedAssets = ['Original shop logo.svg'];
  job.direction.intake.lockedMark = 'Original shop logo.svg';
  job.brief += ' and redesign our logo';
  assert.equal(readPacket(t, job).newMark, true);
});

test('a supplied business name is never a reason to invent replacements', t => {
  const job = research();
  job.brief = 'Redesign the website for Needle, a neighbourhood vinyl bar.';
  explore(t, job);
  for (const slot of job.finalGate.directions) slot.concept.brandName = 'Needle';
  job.finalGate.proposalReview.proposalId = checkConcepts(job).proposalId;
  assert.equal(run(t, 'check-concepts', job).status, 0);
  job.finalGate.directions[0].concept.brandName = 'Renamed';
  assert.equal(run(t, 'check-concepts', job).status, 1);
  job.brief = 'Build a website for a fictional record shop called Needle.';
  assert.match(checkDirection(job).failures.join(' '), /lockedName/);
  job.direction.intake.lockedName = 'Needle';
  assert.equal(readPacket(t, job).newName, false);
});

test('a mark redesign does not require renaming a business', t => {
  const job = research();
  job.brief = 'Redesign our existing logo for the bar. Keep our name.';
  job.creation.isNewBrand = true;
  const packet = readPacket(t, job);
  assert.equal(packet.newMark, true);
  assert.equal(packet.newName, false);
  explore(t, job);
  for (const slot of job.finalGate.directions) slot.concept.brandName = '';
  job.finalGate.proposalReview.proposalId = checkConcepts(job).proposalId;
  assert.equal(run(t, 'check-concepts', job).status, 0);
});

test('concepts need fresh contexts, independent substance and current evidence before the probe', t => {
  const job = research();
  job.brief = 'Make a website for a fictional record shop.';
  job.creation.isNewBrand = true;
  const slots = job.finalGate.directions;
  const probe = job.director.probe;
  probe.path = '';
  job.director.tally.items = [];
  explore(t, job);
  assert.equal(run(t, 'check-concepts', job).status, 0);
  assert.equal(computeNextStep(job).state, 'DIAGNOSTIC_PROBE');
  for (const field of ['contextId', 'brandName', 'experience', 'visualDevice']) {
    const bad = structuredClone(job);
    bad.finalGate.directions[1].concept[field] = slots[0].concept[field].toUpperCase() + '!';
    assert.match(computeNextStep(bad).blockers.join(' '), new RegExp(field));
  }
  slots[0].thesis = 'Corner turns a record sleeve into a turntable.';
  slots[1].thesis = 'Relay turns a record sleeve into a turntable.';
  assert.match(computeNextStep(job).blockers.join(' '), /thesis/);
  slots.forEach((slot, i) => { slot.concept.experience = 'Flip the record sleeve ' + i; });
  assert.match(computeNextStep(job).blockers.join(' '), /experience/);
  explore(t, job);
  slots[1].concept.swapTestPassed = false;
  slots[2].concept.paletteOrigin = '';
  assert.match(checkTally(job).failures.join(' '), /Swap Test.*paletteOrigin/);
  explore(t, job);
  job.direction.intake.lockedAssets.push('Owner supplied a new image');
  assert.match(computeNextStep(job).blockers.join(' '), /packetId/);
  slots.pop();
  assert.match(computeNextStep(job).blockers.join(' '), /three independent/);
});

test('preserve the supplied identity, keep the blind comparison, and bind the build to the pick', t => {
  const dir = makeTempDir(t, 'mira-fixed-');
  const { job } = makeCompleteHeavyJob(t, dir);
  research(job);
  job.director.probe.path = job.director.tally.probePath = job.creation.targetFiles;
  job.direction.intake.lockedName = 'Needle';
  job.direction.intake.lockedFacts.push('Confirmed business name Needle');
  explore(t, job);
  addPairedViews(job, dir);
  job.creation.polish = makeValidDomPolish(dir).polish;
  const fg = job.finalGate;
  assert.equal(checkDivergence(job).ok, true);
  assert.match(checkFinalGate(job).failures.join(' '), /conceptContrasts/);
  fg.conceptContrasts = [
    { ids: ['B', 'A'], distinct: true, evidence: 'The first route enters the room, the second queues a set.' },
    { ids: ['A', 'C'], distinct: true, evidence: 'The walk ends at the doorway while the tasting saves a drink pairing.' },
    { ids: ['B', 'C'], distinct: true, evidence: 'Choosing a listening time differs from comparing a pair of drinks.' },
  ];
  assert.deepEqual(checkCreation(job).failures, []);
  fg.conceptContrasts[0].distinct = false;
  assert.match(checkFinalGate(job).failures.join(' '), /conceptContrasts/);
  fg.conceptContrasts[0].distinct = true;
  for (const packet of [buildDirectorPacket(job), buildFinalGatePacket(job)]) {
    assert.doesNotMatch(JSON.stringify(packet), /session-0|packetId|The first route enters/);
  }
  const bad = structuredClone(job);
  bad.finalGate.directions[0].concept.brandName = 'Something else';
  assert.match(checkDivergence(bad).failures.join(' '), /lockedName/);
  assert.equal(checkFinalGate(bad).ok, false);
  assert.equal(checkCreation(bad).ok, false);
  assert.equal(checkReview(bad).ok, false);
  assert.equal(computeNextStep(bad).state, 'INDEPENDENT_CONCEPTS');
  job.creation.directionChallenge.chosenRough = 'B';
  assert.match(checkCreation(job).failures.join(' '), /owner/);
  Object.assign(fg.selection, { mode: 'blend', selectedIds: ['A', 'B'], blendNotes: 'Keep the street view but allow playing the record.' });
  assert.deepEqual(checkCreation(job).failures, []);
  assert.equal(computeNextStep(job).state, 'READY_TO_PRESENT');
  const fresh = structuredClone(job);
  fresh.workflowVersion = 6;
  fresh.creation.darkModeSupported = false;
  delete fresh.director.probe;
  delete fresh.director.tally;
  delete fresh.finalGate.canaryChecked;
  delete fresh.finalGate.canaryPassedDecoy;
  const task = writePngFile(path.join(dir, 'task.png'), { width: 390, height: 844, shade: 12 });
  fresh.creation.screenshots.light['390-task'] = task;
  fresh.creation.polish.inspectedViews.push(task);
  fresh.review.observations.imagery = 'The doorway photo stays visible as the record starts playing.';
  sealReview(fresh);
  assert.equal(computeNextStep(fresh).state, 'READY_TO_PRESENT');
  const current = structuredClone(fresh);
  current.workflowVersion = 7;
  assert.equal(computeNextStep(current).state, 'INDEPENDENT_CONCEPTS');
  explore(t, current);
  sealReview(current);
  assert.equal(computeNextStep(current).state, 'READY_TO_PRESENT');
  const paired = structuredClone(current);
  paired.workflowVersion = 8;
  explore(t, paired);
  assert.match(checkPolish(paired).failures.join(' '), /1440-task/);
  const desktop = writePngFile(path.join(dir, 'desktop-task.png'), { width: 1440, height: 900, shade: 39 });
  paired.creation.screenshots.light['1440-task'] = desktop;
  paired.creation.polish.inspectedViews.push(desktop);
  const light = paired.creation.screenshots.light;
  [light['390-first'], light['1440-first']] = paired.creation.polish.inspectedViews;
  sealReview(paired);
  assert.equal(computeNextStep(paired).state, 'READY_TO_PRESENT');
  const latest = structuredClone(paired);
  latest.workflowVersion = 9;
  explore(t, latest);
  sealReview(latest);
  assert.equal(computeNextStep(latest).state, 'READY_TO_PRESENT');
  const clear = structuredClone(latest);
  clear.workflowVersion = 10;
  explore(t, clear);
  const gate = clear.finalGate;
  const [a, b, c] = gate.directions;
  assert.match(checkFinalGate(clear).judgeFailures.join(' '), /firstRead/);
  assert.match(readPacket(t, clear).designTest, /smallest view/);
  assert.equal(computeNextStep(clear).state, 'FINAL_GATE');
  const blind = buildFinalGatePacket(clear);
  assert.match(blind.conceptReview, /firstRead/);
  a.firstRead = { cue: 'Listen beside the door', meaning: 'Hear the room before entering', signature: 'A queue curls around the doorframe' };
  b.firstRead = { cue: 'Queue beside the title', meaning: 'Play this set next', signature: 'Spines expand into a timetable' };
  c.firstRead = { cue: 'Linked ingredients', meaning: 'Both flights share a base', signature: 'Two glass stems align on one ingredient' };
  assert.deepEqual(buildFinalGatePacket(clear), blind);
  sealReview(clear);
  assert.equal(computeNextStep(clear).state, 'READY_TO_PRESENT');
  const polish = buildPolishPacket(clear);
  assert.deepEqual(polish.selectedIdeas.map(s => s.firstRead), [a.firstRead, b.firstRead]);
  assert.ok(!JSON.stringify(polish).includes(c.firstRead.signature));
  assert.match(polish.clarityCheck, /composition/);
  for (const signature of [a.firstRead.signature + ' 2', b.concept.composition, gate.proposalReview.originality[1].evidence]) {
    const copy = structuredClone(clear);
    copy.finalGate.directions[1].firstRead.signature = signature;
    assert.match(checkFinalGate(copy).judgeFailures.join(' '), /firstRead.signature/);
  }
  gate.selection = { by: 'owner', mode: 'pick', selectedIds: ['A'], userWords: 'Take the doorway' };
  gate.conceptContrasts = [];
  for (const slot of [b, c]) {
    delete slot.firstRead;
    Object.assign(slot, { status: 'drop', droppedReason: 'The price is hidden behind the artwork.' });
  }
  assert.deepEqual(checkFinalGate(clear).failures, []);
  for (const field of ['cue', 'meaning', 'signature']) {
    const copy = structuredClone(clear);
    copy.finalGate.directions[0].firstRead[field] = '   ';
    assert.match(checkFinalGate(copy).judgeFailures.join(' '), new RegExp('firstRead.' + field));
  }
  clear.workflowVersion = 11;
  explore(t, clear);
  assert.match(checkFinalGate(clear).failures.join(' '), /decisionPath/);
  assert.equal(computeNextStep(clear).owner, 'agent');
  const change = path.join(dir, 'changed-choice.png');
  a.decisionPath = change;
  writePngFile(change, { width: 390, height: 844, shade: 93 });
  assert.match(checkFinalGate(clear).failures.join(' '), /decisionPath/);
  a.renderPaths.unshift(change);
  assert.deepEqual(checkFinalGate(clear).failures, []);
  assert.equal(buildFinalGatePacket(clear).directions[0].decisionPath, change);
  assert.equal(buildPolishPacket(clear).selectedIdeas[0].decisionPath, change);
  assert.match(buildPolishPacket(clear).clarityCheck, /plain list/);
  const extra = writePngFile(path.join(dir, 'second-opening.png'), { width: 390, height: 844, shade: 93 });
  a.renderPaths.push(extra);
  assert.match(checkFinalGate(clear).failures.join(' '), /decisionPath/);
  a.renderPaths.pop();
  const skeleton = a.skeletonPath;
  a.skeletonPath = writePngFile(path.join(dir, 'rough.png'), { width: 390, height: 500 });
  a.renderPaths.unshift(a.skeletonPath);
  assert.ok(!checkDivergence(clear).failures.some(f => f.includes('decisionPath')));
  writePngFile(change, { width: 390, height: 500, shade: 93 });
  assert.match(checkDivergence(clear).failures.join(' '), /decisionPath/);
  fs.writeFileSync(change, 'invalid');
  assert.match(checkDivergence(clear).failures.join(' '), /decisionPath/);
  a.renderPaths.shift();
  a.skeletonPath = skeleton;
  for (const [width, height, shade] of [[390, 844, 60], [390, 600, 95], [1440, 900, 93]]) {
    writePngFile(change, { width, height, shade });
    assert.match(checkFinalGate(clear).failures.join(' '), /decisionPath/);
  }
  a.staticReason = 'The printed menu describes one fixed set of pairings.';
  assert.match(checkFinalGate(clear).failures.join(' '), /decisionPath/);
  a.renderPaths.shift();
  delete a.decisionPath;
  assert.deepEqual(checkFinalGate(clear).failures, []);
  assert.ok(!JSON.stringify(buildFinalGatePacket(clear)).includes(a.staticReason));
  clear.workflowVersion = 12;
  explore(t, clear);
  assert.match(checkFinalGate(clear).judgeFailures.join(' '), /firstRead.focus/);
  assert.equal(computeNextStep(clear).owner, 'independent-judge');
  const unjudged = buildFinalGatePacket(clear);
  assert.match(unjudged.decisionCheck, /firstRead.contrast/);
  a.firstRead.focus = 'clear';
  a.firstRead.contrast = a.firstRead.signature;
  assert.match(checkFinalGate(clear).judgeFailures.join(' '), /firstRead.contrast/);
  a.firstRead.contrast = 'The door handle leads while the smaller street name locates the venue.';
  assert.deepEqual(checkFinalGate(clear).failures, []);
  assert.equal(buildPolishPacket(clear).selectedIdeas[0].firstRead.contrast, a.firstRead.contrast);
  for (const focus of ['competing', 'decorative']) {
    a.firstRead.focus = focus;
    assert.deepEqual(buildFinalGatePacket(clear), unjudged);
    assert.match(checkFinalGate(clear).judgeFailures.join(' '), /firstRead.focus/);
    const step = computeNextStep(clear);
    assert.equal(step.owner, 'agent');
    assert.equal(step.state, 'ANCHOR_BREAK_AND_CREATE');
    assert.ok(step.blockers.some(reason => reason.includes(focus)));
  }
  const conflicted = structuredClone(latest);
  conflicted.finalGate.judge = 'CRITIC';
  assert.match(checkFinalGate(conflicted).judgeFailures.join(' '), /proposal critic/);
  conflicted.finalGate.judge = 'session-0';
  assert.match(checkFinalGate(conflicted).judgeFailures.join(' '), /concept designer/);
  latest.finalGate.proposalReview.originality[0].original = false;
  assert.equal(computeNextStep(latest).state, 'INDEPENDENT_CONCEPTS');
  const incomplete = structuredClone(paired);
  incomplete.finalGate.directions[0].bestFor = '';
  const repair = computeNextStep(incomplete);
  assert.match(repair.blockers.join(' '), /bestFor/);
  assert.equal(repair.owner, 'agent');
  assert.match(repair.command, /check-divergence/);
  incomplete.finalGate.directions[0].status = 'pending';
  assert.equal(computeNextStep(incomplete).owner, 'agent');
  writePngFile(desktop, { width: 1440, height: 900, shade: 40 });
  assert.match(checkReview(paired).failures.join(' '), /review.proof is missing or stale/);
  current.finalGate.selection = {};
  assert.equal(computeNextStep(current).state, 'AWAIT_USER_SELECTION');
  current.finalGate.conceptContrasts.pop();
  assert.equal(computeNextStep(current).state, 'FINAL_GATE');
  delete fresh.director.overlay.mustCarryFacts;
  assert.match(checkDirection(fresh).failures.join(' '), /mustCarryFacts/);
  assert.equal(computeNextStep(fresh).state, 'DIRECTION_RESEARCH');
  fg.conceptContrasts[1].evidence = fg.conceptContrasts[0].evidence;
  assert.equal(checkFinalGate(job).ok, false);
  delete job.director;
  assert.match(checkCreation(job).failures.join(' '), /Stage 4/);
});

test('concepts alone never count as rendered comps or permit skipping the independent tally', t => {
  const job = explore(t, research());
  const probe = path.join(makeTempDir(t, 'mira-probe-'), 'probe.png');
  job.director.probe.path = job.director.tally.probePath = probe;
  assert.equal(computeNextStep(job).state, 'DIRECTOR_TALLY');
  writePngFile(probe, { width: 390, height: 844 });
  assert.equal(computeNextStep(job).state, 'ANCHOR_BREAK_AND_CREATE');
  job.director.tally.modelFamily = job.creation.authorModelFamily;
  assert.equal(computeNextStep(job).state, 'DIRECTOR_TALLY');
  for (const scope of ['light', 'tweak']) {
    job.scope = scope;
    assert.equal(run(t, 'concept-packet', job).status, 2);
    assert.equal(checkDirection(job).failures.some(f => /concept/i.test(f)), false);
  }
  job.scope = 'heavy';
  job.workflowVersion = 4;
  assert.match(checkDirection(job).failures.join(' '), /Swap-Test graphic thesis/);
});

test('shop can be the label of a page or link without renaming the business', t => {
  const job = research();
  for (const change of ['Rename the shop page to Store.', 'Rename the shop link in the menu.']) {
    job.brief = 'Redesign our Toronto chocolate shop website. ' + change;
    assert.equal(readPacket(t, job).newName, false, change);
  }
});

test('new work goes from checked concepts to real drafts and keeps any recorded rejection', t => {
  const job = explore(t, research());
  job.workflowVersion = 6;
  const { probe, tally } = job.director;
  delete job.director.probe;
  delete job.director.tally;
  assert.equal(computeNextStep(job).state, 'ANCHOR_BREAK_AND_CREATE');
  job.scope = 'light';
  delete job.finalGate;
  assert.equal(computeNextStep(job).state, 'APPLY_REPAIR');
  Object.assign(job.director, { probe, tally });
  tally.verdict = 'restart_probe';
  assert.equal(computeNextStep(job).state, 'DIAGNOSTIC_PROBE');
  assert.match(checkCreation(job).failures.join(' '), /restart_probe/);
});

test('a blend requires a distinct task capture in polish and seals it in the independent review', t => {
  const dir = makeTempDir(t, 'mira-blend-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 6;
  job.creation.polish = makeValidDomPolish(dir).polish;
  job.finalGate.selection.mode = 'blend';
  job.creation.darkModeSupported = false;
  const shots = job.creation.screenshots.light;
  const views = job.creation.polish.inspectedViews;
  assert.match(checkPolish(job).failures.join(' '), /390-task/);
  shots['390-task'] = views[0];
  assert.equal(checkPolish(job).ok, false);
  const detail = path.join(dir, 'detail.png');
  shots['390-task'] = writePngFile(detail, { width: 390, height: 844, shade: 13 });
  assert.equal(checkPolish(job).ok, false);
  views.push(detail);
  assert.deepEqual(checkPolish(job).failures, []);
  sealReview(job);
  writePngFile(detail, { width: 390, height: 844, shade: 14 });
  assert.match(checkReview(job).failures.join(' '), /review.proof is missing or stale/);
});

test('independent review needs a visual decision and blocks a major unresolved mismatch', t => {
  const dir = makeTempDir(t, 'mira-visual-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 6;
  job.scope = 'light';
  delete job.finalGate;
  delete job.director.probe;
  delete job.director.tally;
  job.creation.polish = makeValidDomPolish(dir).polish;
  job.review.observations.scope = 'Existing entry and schedule preserved.';
  delete job.review.looksMachineMade;
  job.review.findings.push({ severity: 'major', observation: 'The cut view is drawn.', problem: 'The finish changed.', fix: 'Use a matching photograph.' });
  const errors = checkReview(job).failures.join(' ');
  for (const issue of [/looksMachineMade/, /observations.imagery/, /unresolved major/]) assert.match(errors, issue);
  job.review.looksMachineMade = false;
  job.review.observations.imagery = 'The doorway stays photographic at both scales. The blue trim is intact.';
  job.review.findings[1].resolved = true;
  job.creation.polish.staticReason = 'Only the printed hours changed. There is no secondary view.';
  job.review.modelFamily = 'Google';
  assert.match(checkReview(job).failures.join(' '), /review.modelFamily/);
  job.review.modelFamily = 'OpenAI';
  assert.deepEqual(checkReview(job).failures, []);
});

test('v5 light cannot skip the pending probe in standalone gates', t => {
  const dir = makeTempDir(t, 'mira-light-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 5;
  job.scope = 'light';
  delete job.finalGate;
  job.director.probe = { path: '' };
  job.director.tally = { verdict: 'pending' };
  job.creation.polish = makeValidDomPolish(dir).polish;
  assert.equal(computeNextStep(job).state, 'DIAGNOSTIC_PROBE');
  for (const check of [checkCreation, checkReview]) assert.match(check(job).failures.join(' '), /Stage 4/);
});

test('raw unfamiliar industries require the same light overlay as the resolved profile', () => {
  const job = makeDirectedJob();
  Object.assign(job, { workflowVersion: 6, scope: 'light', industry: 'beekeeping' });
  job.director.overlay = {};
  assert.match(checkDirection(job).failures.join(' '), /director.overlay/);
});

test('picks need a changed view unless the task is static', t => {
  const dir = makeTempDir(t, 'mira-pick-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 6;
  job.creation.polish = makeValidDomPolish(dir).polish;
  assert.match(checkPolish(job).failures.join(' '), /390-task/);
  job.creation.polish.staticReason = 'Only the printed hours changed. There is no secondary view.';
  assert.deepEqual(checkPolish(job).failures, []);
  job.finalGate.selection.mode = 'blend';
  assert.match(checkPolish(job).failures.join(' '), /390-task/);
});

test('a task cannot duplicate ordinary or pre-edit pixels even with different metadata', t => {
  const dir = makeTempDir(t, 'mira-copy-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 6;
  const p = job.creation.polish = makeValidDomPolish(dir).polish;
  const shots = job.creation.screenshots.light;
  const dims = { width: 390, height: 844, shade: 13 };
  const ordinary = writePngFile(shots[390], dims);
  const task = writePngFile(path.join(dir, 'changed.png'), { ...dims, extraChunks: [['tEXt', Buffer.from('note')]] });
  shots['390-task'] = task;
  p.inspectedViews.push(task);
  job.creation.darkModeSupported = false;
  assert.match(checkPolish(job).failures.join(' '), /390-task/);
  shots[390] = p.inspectedViews[0];
  p.beforeRenderPaths = [ordinary];
  assert.match(checkPolish(job).failures.join(' '), /390-task/);
  p.beforeRenderPaths = [];
  shots['390-task'] = task.replaceAll('\\', '/');
  assert.deepEqual(checkPolish(job).failures, []);
  job.creation.darkModeSupported = true;
  assert.match(checkPolish(job).failures.join(' '), /dark.*390-task/);
  const dark = job.creation.screenshots.dark['390-task'] = path.join(dir, 'dark-task.png');
  p.inspectedViews.push(dark);
  fs.copyFileSync(task, dark);
  assert.match(checkPolish(job).failures.join(' '), /dark.*390-task/);
  writePngFile(dark, { ...dims, shade: 111 });
  assert.deepEqual(checkPolish(job).failures, []);
});

test('one concept per worker, three independent roughs and a critic, with saved packet compatibility', t => {
  const job = research();
  job.workflowVersion = 6;
  const old = readPacket(t, job);
  assert.match(old.task, /three unrelated proposals/);
  job.workflowVersion = 7;
  delete job.director.probe;
  delete job.director.tally;
  const current = readPacket(t, job);
  assert.equal(current.proposalsPerWorker, 1);
  assert.notEqual(current.packetId, old.packetId);
  assert.doesNotMatch(computeNextStep(job).action, /three proposals per worker/);
  assert.doesNotMatch(JSON.stringify(current), /Leader A|do not copy palette|private motif/);
  explore(t, job);
  assert.equal(computeNextStep(job).state, 'ANCHOR_BREAK_AND_CREATE');
  job.finalGate.proposalReview.pairs.pop();
  assert.equal(computeNextStep(job).state, 'INDEPENDENT_CONCEPTS');
  job.workflowVersion = 6;
  assert.deepEqual(readPacket(t, job), old);
});

test('new draft and polish packets omit unused probe instructions and include both task captures', () => {
  const job = research();
  job.workflowVersion = 7;
  delete job.director.probe;
  delete job.director.tally;
  job.creation.screenshots = { light: { '390-task': 'day.png' }, dark: { '390-task': 'night.png' } };
  const polish = buildPolishPacket(job);
  assert.deepEqual(polish.taskViews, { light: 'day.png', dark: 'night.png' });
  for (const packet of [polish, buildFinalGatePacket(job)]) {
    assert.doesNotMatch(packet.director.cardText, /restart_probe/);
    assert.match(packet.director.cardText, /Hard Fails/);
  }
  assert.match(buildDirectorPacket(job).director.cardText, /restart_probe/);
});

test('blind judges see the work without the pitch and polish receives only the chosen ideas', t => {
  const job = research();
  job.workflowVersion = 8;
  delete job.director.probe;
  delete job.director.tally;
  explore(t, job);
  const [a, b, c] = job.finalGate.directions;
  Object.assign(a, { archetype: 'tour', bestFor: 'fans', biggestRisk: 'pace', renderPaths: ['a.png'] });
  job.finalGate.selection = { mode: ' Blend ', selectedIds: ['a', 'B'], blendNotes: 'Keep the route and the playable sleeve.' };
  const packet = buildFinalGatePacket(job);
  assert.deepEqual(packet.directions[0].renderPaths, ['a.png']);
  for (const key of ['archetype', 'thesis', 'bestFor', 'biggestRisk']) assert.ok(!(key in packet.directions[0]));
  assert.ok(!JSON.stringify(packet).includes(a.thesis));
  const polish = buildPolishPacket(job);
  assert.deepEqual(polish.selectedIdeas, [a, b].map(({id, concept}) => ({
    id, visualDevice: concept.visualDevice, experience: concept.experience,
  })));
  assert.equal(polish.blendNotes, job.finalGate.selection.blendNotes);
  assert.ok(!JSON.stringify(polish).includes(c.concept.visualDevice));
  assert.equal(buildFinalGatePacket({ ...job, workflowVersion: 7 }).directions[0].thesis, a.thesis);
});

test('paired task views require fresh mobile and desktop proof per theme, or an entirely static task', t => {
  const dir = makeTempDir(t, 'mira-paired-task-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 8;
  const p = job.creation.polish = makeValidDomPolish(dir).polish;
  p.staticReason = 'Only printed opening hours changed on the sign.';
  const { light, dark } = job.creation.screenshots;
  const capture = (name, width, shade) => writePngFile(path.join(dir, name + '.png'), { width, height: 844, shade });
  [light['390-first'], light['1440-first']] = p.inspectedViews;
  dark['390-first'] = capture('night-opening', 390, 17);
  dark['1440-first'] = capture('night-wide', 1440, 18);
  const errors = () => checkPolish(job).failures.join(' ');
  assert.match(errors(), /dark.*390-first/);
  p.inspectedViews.push(dark['390-first'], dark['1440-first']);
  assert.equal(errors(), '');
  p.inspectedViews.pop();
  light['390-task'] = capture('phone', 390, 13);
  p.inspectedViews.push(light['390-task']);
  assert.match(errors(), /light.*1440-task/);
  delete p.staticReason;
  light['1440-task'] = capture('desktop', 1440, 14);
  assert.match(errors(), /1440-task/);
  p.inspectedViews.push(light['1440-task']);
  assert.match(errors(), /dark.*1440-task/);
  dark['390-task'] = capture('night', 390, 15);
  dark['1440-task'] = capture('duplicate', 1440, 14);
  p.inspectedViews.push(dark['390-task'], dark['1440-task']);
  assert.match(errors(), /dark.*1440-task/);
  capture('duplicate', 1440, 16);
  assert.match(errors(), /dark.*1440-first/);
  p.inspectedViews.push(dark['1440-first']);
  assert.equal(errors(), '');
  const originals = p.inspectedViews.splice(0, 2);
  assert.match(errors(), /light.*1440-first/);
  p.inspectedViews.push(...originals);
  const packet = buildPolishPacket(job);
  assert.deepEqual(packet.desktopTaskViews, { light: light['1440-task'], dark: dark['1440-task'] });
  p.beforeRenderPaths = [capture('old', 1440, 16)];
  assert.match(errors(), /dark.*1440-task/);
  job.creation.darkModeSupported = false;
  assert.equal(errors(), '');
  assert.deepEqual(buildPolishPacket(job).desktopTaskViews, { light: light['1440-task'] });
  light['1440-task'] = light['390-task'];
  assert.match(errors(), /1440-task/);
});

test('a dark opening needs its own pixels even with a distinct filename', t => {
  const dir = makeTempDir(t, 'mira-theme-opening-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 8;
  const p = job.creation.polish = makeValidDomPolish(dir).polish;
  const { light, dark } = job.creation.screenshots;
  [light['390-first'], light['1440-first']] = p.inspectedViews;
  for (const width of [390, 1440]) {
    const key = width + '-first';
    fs.copyFileSync(light[key], dark[key]);
    p.inspectedViews.push(dark[key]);
    for (const [i, shots] of [light, dark].entries()) {
      const file = path.join(dir, width + '-' + i + '.png');
      shots[width + '-task'] = writePngFile(file, { width, height: 844, shade: 10 + i });
      p.inspectedViews.push(file);
    }
  }
  assert.match(checkPolish(job).failures.join(' '), /dark.*390-first/);
});

test('an original selected draft cannot serve as a fresh task capture', t => {
  const dir = makeTempDir(t, 'mira-selected-task-');
  const { job } = makeCompleteHeavyJob(t, dir);
  job.workflowVersion = 8;
  job.creation.darkModeSupported = false;
  addPairedViews(job, dir);
  const p = job.creation.polish = makeValidDomPolish(dir).polish;
  const shots = job.creation.screenshots.light;
  [shots['390-first'], shots['1440-first']] = p.inspectedViews;
  const [, phone, desktop] = job.finalGate.directions[0].renderPaths;
  shots['390-task'] = phone;
  shots['1440-task'] = desktop;
  p.inspectedViews.push(phone, desktop);
  const errors = checkPolish(job).failures.join(' ');
  assert.match(errors, /390-task/);
  assert.match(errors, /1440-task/);
});
