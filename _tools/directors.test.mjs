import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { REPO_ROOT } from './lib/evidence.mjs';
import { DIRECTORS, inferMedium, routeDirector } from './lib/routing.cjs';
import {
  DIRECTORS_DIR,
  listDirectors,
  loadDirectorCard,
  buildDirectorPacket,
  checkTally,
  computeNextStep,
} from './lib/director.mjs';
import { buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { checkDirection, checkCreation, checkReview } from './lib/gates.mjs';
import { addPairedViews, makeCompleteHeavyJob, makeDirectedJob, makeTempDir, makeValidDomPolish } from './phase4-fixture.mjs';

const CLI = path.join(REPO_ROOT, '_tools', 'mira.mjs');

test('next reuses gate evidence within one lookup and rechecks it on later calls', (t) => {
  const dir = makeTempDir(t, 'mira-dir-lookup-');
  const { job } = makeCompleteHeavyJob(t, dir);
  addPairedViews(job, dir);
  const { polish, mobilePng } = makeValidDomPolish(dir);
  job.creation.polish = polish;
  const receipt = job.creation.receiptPath;
  const reads = new Map([
    [job.finalGate.directions[0].proofPath, 0],
    [mobilePng, 0],
    [receipt, 0],
  ]);
  const readFile = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...args) => {
    if (reads.has(file)) reads.set(file, reads.get(file) + 1);
    return readFile(file, ...args);
  });

  assert.equal(computeNextStep(job).state, 'READY_TO_PRESENT');
  assert.deepEqual([...reads.values()], [2, 1, 2]);

  fs.writeFileSync(receipt, '{}');
  assert.equal(computeNextStep(job).state, 'ANCHOR_BREAK_AND_CREATE');
  assert.equal(checkCreation(job).ok, false);
  assert.equal(checkReview(job).ok, false);
});

test('All 7 medium directors stay lean and deliver the shared tally rules', () => {
  const guide = fs.readFileSync(path.join(DIRECTORS_DIR, 'CONTEXT.md'), 'utf8');
  const rules = guide.split('## Tally Rules')[1].split(/^## /m)[0].trim();
  for (const verdict of ['KEEP', 'FIX', 'KILL']) assert.ok(rules.includes(verdict), 'Missing shared ' + verdict);
  assert.ok(fs.existsSync(path.join(DIRECTORS_DIR, '_overlay.md')));
  const overlayLines = fs.readFileSync(path.join(DIRECTORS_DIR, '_overlay.md'), 'utf8').trim().split(/\r?\n/).length;
  assert.ok(overlayLines <= 65, `_overlay.md too long: ${overlayLines} lines`);

  const list = listDirectors();
  assert.deepEqual(list.map((d) => d.id).sort(), Object.keys(DIRECTORS).sort());
  assert.equal(list.length, 7);

  for (const d of list) {
    assert.ok(d.lines <= 80, `${d.id}.md exceeds 80 lines (${d.lines})`);
    assert.ok(d.chars <= 3200, `${d.id}.md exceeds 3200 chars (${d.chars})`);
    for (const cardId of d.loadsCards) {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'cards', `${cardId}.md`)), `${d.id}.md references missing card ${cardId}`);
    }
    const loaded = loadDirectorCard(d.id);
    assert.match(loaded.content, /## Field Laws/);
    assert.match(loaded.content, /## Slop Blacklist/);
    assert.match(loaded.content, /## Hard Fails/);
    assert.match(loaded.content, /## Proof Captures/);
    const sections = loaded.content.split('## Tally Rules').slice(1);
    assert.deepEqual(sections.map(s => s.trim()), [rules], d.id + ' must deliver the shared rules once');
  }
});

test('inferMedium and routeDirector route all 7 mediums and key edge cases accurately', () => {
  const cases = [
    ['restaurant website with menu', 'web'],
    ['printed dinner menu card', 'print'],
    ['Afrobeats club night flyer', 'print'],
    ['craft beer packaging and wine label design', 'print'],
    ['mobile web landing page', 'web'],
    ['iOS booking app', 'mobile'],
    ['Android delivery dashboard app', 'mobile'],
    ['investor pitch deck', 'campaign'],
    ['Instagram carousel ad creative for launch', 'campaign'],
    ['bakery logo', 'brand'],
    ['bakery website and logo', 'web'],
    ['WebGL 3D showcase', 'spatial'],
    ['inventory dashboard table for warehouse staff', 'product-ui'],
    ['Design an Instagram clone iOS app', 'mobile'],
    ['Design a mobile app for booking poster prints', 'mobile'],
    ['Build the slides component in our SaaS dashboard settings', 'product-ui'],
    ['Add a carousel to the homepage of our bakery site', 'web'],
    ['A web page for our packaging company', 'web'],
    ['Flyer for an iPhone repair shop', 'print'],
    ['Poster for an Android developer meetup', 'print'],
    ['Flyer announcing new table settings at our restaurant', 'print'],
    ['Flyer for a mobile app launch party', 'print'],
    ['Poster promoting our web app', 'print'],
    ['Flyer maker app for Android', 'mobile'],
    ['Dashboard for managing poster orders', 'product-ui'],
    ['Mobile ordering app for a poster shop', 'mobile'],
    ['Flyer-maker app for Android', 'mobile'],
    ['Print-on-demand dashboard for sellers', 'product-ui'],
    ['Signage company website', 'web'],
    ['Brochure website for a dentist', 'web'],
  ];
  for (const [brief, expected] of cases) {
    assert.equal(inferMedium(brief), expected, brief);
    const routed = routeDirector(brief);
    assert.equal(routed.id, expected, brief);
    assert.equal(routed.overlayRequired, true, brief);
    assert.equal(routed.file, `directors/${expected}.md`, brief);
  }
  assert.equal(inferMedium('restaurant website with menu', { medium: 'print' }), 'print');
  const unfamiliar = routeDirector('Design a vinyl sleeve for a Great Lakes field-recording collective');
  assert.equal(unfamiliar.id, 'print');
  assert.equal(unfamiliar.overlayRequired, true);
  const trulyUnknown = routeDirector('Design a control console display for marine buoy telemetry');
  assert.equal(trulyUnknown.industry, 'unfamiliar');
  assert.equal(trulyUnknown.overlayRequired, true);
});

test('checkDirection enforces direction.intake.blockingGaps when present and stays backwards-compatible when omitted', (t) => {
  const good = makeDirectedJob();
  assert.equal(checkDirection(good).ok, true, JSON.stringify(checkDirection(good).failures));

  const blocked = structuredClone(good);
  blocked.direction.intake.blockingGaps = ['Confirm real Friday door time'];
  const res = checkDirection(blocked);
  assert.equal(res.ok, false);
  assert.ok(res.failures.some((f) => /blockingGaps/i.test(f)));

  const omitted = structuredClone(good);
  delete omitted.direction.intake;
  assert.equal(checkDirection(omitted).ok, true);
});

test('checkTally enforces every Phase 1 rule RED -> GREEN', (t) => {
  const good = makeDirectedJob();
  assert.equal(checkTally(good).ok, true, JSON.stringify(checkTally(good).failures));

  const mutations = [
    ['bad director id', (j) => { j.director.id = 'nonexistent'; }, /Invalid director\.id/],
    ['incomplete overlay on heavy', (j) => { j.director.overlay.leadersCited = ['Only one']; }, /leadersCited/],
    ['duplicate nicheLaws rejected', (j) => { j.director.overlay.nicheLaws = ['Repeated concrete law here', 'Repeated concrete law here', 'Repeated concrete law here']; }, /nicheLaws/],
    ['duplicate nicheSlopTells rejected', (j) => { j.director.overlay.nicheSlopTells = ['Repeated slop tell', 'Repeated slop tell', 'Repeated slop tell']; }, /nicheSlopTells/],
    ['missing overlay on unfamiliar light job', (j) => { j.scope = 'light'; j.industry = 'unfamiliar'; delete j.director.overlay; }, /Dynamic Niche Overlay/],
    ['self-reviewer Mira', (j) => { j.director.tally.reviewer = 'Mira v2'; }, /cannot be the builder/],
    ['self-reviewer Mira Director', (j) => { j.director.tally.reviewer = 'Mira Director'; }, /cannot be the builder/],
    ['self-reviewer mira-field-director', (j) => { j.director.tally.reviewer = 'mira-field-director'; }, /cannot be the builder/],
    ['reviewer matches author', (j) => { j.director.tally.reviewer = 'mira'; }, /cannot be the builder/],
    ['missing authorModelFamily', (j) => { delete j.creation.authorModelFamily; }, /authorModelFamily/],
    ['same model family', (j) => { j.director.tally.modelFamily = 'Gemini'; }, /modelFamily/],
    ['same model family with version', (j) => { j.director.tally.modelFamily = 'Gemini 4'; }, /modelFamily/],
    ['same model family Opus5.5 vs claude', (j) => { j.creation.authorModelFamily = 'claude'; j.director.tally.modelFamily = 'Opus5.5'; }, /modelFamily/],
    ['same model family Sonnet5 vs claude', (j) => { j.creation.authorModelFamily = 'claude'; j.director.tally.modelFamily = 'Sonnet5'; }, /modelFamily/],
    ['same model family GPT6 vs openai', (j) => { j.creation.authorModelFamily = 'openai'; j.director.tally.modelFamily = 'GPT6'; }, /modelFamily/],
    ['same model family ChatGPT vs openai', (j) => { j.creation.authorModelFamily = 'openai'; j.director.tally.modelFamily = 'ChatGPT'; }, /modelFamily/],
    ['independentContext false', (j) => { j.director.tally.independentContext = false; }, /independentContext/],
    ['blindFirewallConfirmed false', (j) => { j.director.tally.blindFirewallConfirmed = false; }, /blindFirewallConfirmed/],
    ['prescanPassed false', (j) => { j.director.tally.prescanPassed = false; }, /prescanPassed/],
    ['canaryChecked false', (j) => { j.director.tally.canaryChecked = false; }, /canaryChecked/],
    ['canaryPassedDecoy true', (j) => { j.director.tally.canaryPassedDecoy = true; }, /Canary failed/],
    ['canaryPassedDecoy string true', (j) => { j.director.tally.canaryPassedDecoy = 'true'; }, /canaryPassedDecoy/],
    ['fewer than 3 aiTells', (j) => { j.director.tally.aiTells = j.director.tally.aiTells.slice(0, 2); }, /aiTells/],
    ['boilerplate aiTell none', (j) => { j.director.tally.aiTells[2] = 'None found, looks clean!'; }, /aiTells/],
    ['boilerplate aiTell looks good', (j) => { j.director.tally.aiTells[2] = 'This looks good overall honestly'; }, /aiTells/],
    ['boilerplate aiTell set all vacuous', (j) => { j.director.tally.aiTells = ['No AI tells found', 'Looks good to me overall', 'No visible issues found']; }, /aiTells/],
    ['boilerplate aiTell negative claims', (j) => { j.director.tally.aiTells = ['No AI tells were found', 'There are no AI tells', 'I found no issues here']; }, /aiTells/],
    ['boilerplate aiTell extended phrases', (j) => { j.director.tally.aiTells = ['No AI-generated tells found', 'No clear AI tells found anywhere', 'No noticeable AI tells anywhere']; }, /aiTells/],
    ['missing tally probePath', (j) => { j.director.tally.probePath = ''; }, /probePath/],
    ['mismatched tally probePath', (j) => { j.director.tally.probePath = 'C:/tmp/old-probe.html'; }, /probePath/],
    ['keep locksLayout true', (j) => { j.director.tally.items[0].locksLayout = true; }, /locksLayout/],
    ['keep locksLayout string true', (j) => { j.director.tally.items[0].locksLayout = 'true'; }, /locksLayout/],
    ['fix locksLayout true', (j) => { j.director.tally.items[1].locksLayout = true; }, /locksLayout/],
    ['keep kind layout', (j) => { j.director.tally.items[0].kind = 'layout'; }, /layout cannot be locked/],
    ['fix missing check', (j) => { j.director.tally.items[1].check = ''; }, /observable verification check/],
    ['kill missing banRule', (j) => { j.director.tally.items[2].banRule = ''; }, /banRule/],
    ['unresolved restart_probe kill', (j) => { j.director.tally.items[2].scope = 'restart_probe'; j.director.tally.items[2].resolved = false; }, /Unresolved restart_probe/],
    ['probe non-object rejected', (j) => { j.director.probe = 'x'; }, /director\.probe/],
    ['empty probe.path rejected', (j) => { j.director.probe.path = ''; }, /probe\.path/],
    ['excessive maxRestarts rejected', (j) => { j.director.probe.maxRestarts = 99; j.director.probe.restartsUsed = 50; }, /maxRestarts/],
    ['restart cap exceeded', (j) => { j.director.probe.restartsUsed = 2; j.director.probe.maxRestarts = 1; }, /restart cap exceeded/i],
    ['verdict restart_probe', (j) => { j.director.tally.verdict = 'restart_probe'; }, /restart_probe/],
    ['no keep item', (j) => { j.director.tally.items = j.director.tally.items.filter((i) => i.verdict !== 'keep'); }, /at least 1 KEEP/],
  ];

  for (const [label, mutate, pattern] of mutations) {
    const copy = structuredClone(good);
    mutate(copy);
    const res = checkTally(copy);
    assert.equal(res.ok, false, `Expected failure for: ${label}`);
    assert.match(res.failures.join('\n'), pattern, `Unexpected failure message for: ${label}`);
  }

  // Real concrete tells beginning with "Clean-", "Fine", or "None of" must NOT be rejected as boilerplate
  const realPhrasing = structuredClone(good);
  realPhrasing.director.tally.aiTells = [
    'Clean-white cards with blue icon tiles look templated in the hero.',
    'Fine hairline rules around every stat block create generic SaaS noise.',
    'None of the menu prices align vertically in the mobile viewport.',
  ];
  assert.equal(checkTally(realPhrasing).ok, true, JSON.stringify(checkTally(realPhrasing).failures));

  const realNegativeTells = structuredClone(good);
  realNegativeTells.director.tally.aiTells = [
    'No visible issue date on the poster header.',
    'No real problem statement above the fold, only stock slogans.',
    'Fine hairline rules around every stat block create generic SaaS noise.',
  ];
  assert.equal(checkTally(realNegativeTells).ok, true, JSON.stringify(checkTally(realNegativeTells).failures));

  // Slash/case normalization on Windows probe paths matches cleanly
  const slashMatch = structuredClone(good);
  slashMatch.director.probe.path = 'C:\\tmp\\probe\\index.html';
  slashMatch.director.tally.probePath = 'C:/tmp/probe/index.html';
  assert.equal(checkTally(slashMatch).ok, true, JSON.stringify(checkTally(slashMatch).failures));
});

test('buildDirectorPacket firewalls creation and review state and loads only 1 director card', (t) => {
  const job = makeCompleteHeavyJob(t, makeTempDir(t, 'mira-dir-proof-')).job;
  const packet = buildDirectorPacket(job);
  const raw = JSON.stringify(packet);

  assert.equal(packet.director.id, 'web');
  assert.equal(packet.firewall.blind, true);
  assert.ok(packet.director.cardText.includes('# Web & Editorial Director'));
  assert.ok(!packet.director.cardText.includes('# Print & Physical Director'));
  assert.equal('creation' in packet, false);
  assert.equal('review' in packet, false);
  assert.ok(!raw.includes('full-bleed-door-first'));
  assert.ok(!raw.includes('Auto-playing intro carousel'));
  assert.ok(!raw.includes('fresh-reviewer-gpt'));
  assert.ok(!raw.includes('Door photo and confirmed 8pm opening solve arrival confusion immediately.'));
});

test('computeNextStep walks every state and bypasses tally on tweak', (t) => {
  // 1. BLOCKED_INTAKE (vague)
  assert.equal(computeNextStep({ brief: 'make it pop' }).state, 'BLOCKED_INTAKE');

  // 2. BLOCKED_INTAKE (blockingGaps)
  const job = makeCompleteHeavyJob(t, makeTempDir(t, 'mira-dir-proof-')).job;
  const blocked = structuredClone(job);
  blocked.direction.intake.blockingGaps = ['Missing street address'];
  assert.equal(computeNextStep(blocked).state, 'BLOCKED_INTAKE');

  // 3. DIRECTION_RESEARCH
  const noDir = structuredClone(job);
  noDir.direction.competitors = [];
  assert.equal(computeNextStep(noDir).state, 'DIRECTION_RESEARCH');

  // 4. DIAGNOSTIC_PROBE
  const noProbe = structuredClone(job);
  noProbe.director.probe.path = '';
  noProbe.director.tally.items = [];
  assert.equal(computeNextStep(noProbe).state, 'DIAGNOSTIC_PROBE');

  // 5. DIRECTOR_TALLY
  const badTally = structuredClone(job);
  badTally.director.tally.prescanPassed = false;
  assert.equal(computeNextStep(badTally).state, 'DIRECTOR_TALLY');

  // 6. Full restart lifecycle: p1 rejected -> fresh p2 tallied (even if old tally remains) -> p2 rejected escalates
  const p1Rejected = structuredClone(job);
  p1Rejected.director.probe.path = 'C:/tmp/probe-1.html';
  p1Rejected.director.probe.restartsUsed = 0;
  p1Rejected.director.probe.maxRestarts = 1;
  p1Rejected.director.tally.probePath = 'C:/tmp/probe-1.html';
  p1Rejected.director.tally.verdict = 'restart_probe';
  assert.equal(computeNextStep(p1Rejected).state, 'DIAGNOSTIC_PROBE');

  // Fresh probe p2 with old stale tally still attached -> DIRECTOR_TALLY
  const p2StaleTally = structuredClone(p1Rejected);
  p2StaleTally.director.probe.path = 'C:/tmp/probe-2.html';
  p2StaleTally.director.probe.restartsUsed = 1;
  assert.equal(computeNextStep(p2StaleTally).state, 'DIRECTOR_TALLY');

  // Fresh probe p2 with cleared tally -> DIRECTOR_TALLY
  const p2ClearedTally = structuredClone(p2StaleTally);
  p2ClearedTally.director.tally.probePath = '';
  p2ClearedTally.director.tally.verdict = 'pending';
  p2ClearedTally.director.tally.items = [];
  assert.equal(computeNextStep(p2ClearedTally).state, 'DIRECTOR_TALLY');

  // Fresh probe p2 at 1/1 with verdict still restart_probe and empty tally.probePath -> DIRECTOR_TALLY
  const p2EmptyProbePath = structuredClone(p2StaleTally);
  p2EmptyProbePath.director.tally.probePath = '';
  assert.equal(computeNextStep(p2EmptyProbePath).state, 'DIRECTOR_TALLY');

  // Slash-equivalent paths count as the SAME probe (restart_probe at 0/1 -> DIAGNOSTIC_PROBE, 1/1 -> ESCALATE_HUMAN)
  const samePathSlashes = structuredClone(p1Rejected);
  samePathSlashes.director.probe.path = 'C:\\tmp\\p.html';
  samePathSlashes.director.tally.probePath = 'C:/tmp/p.html';
  assert.equal(computeNextStep(samePathSlashes).state, 'DIAGNOSTIC_PROBE');
  samePathSlashes.director.probe.restartsUsed = 1;
  assert.equal(computeNextStep(samePathSlashes).state, 'ESCALATE_HUMAN');

  // p2 ALSO rejected -> ESCALATE_HUMAN
  const escalated = structuredClone(p2StaleTally);
  escalated.director.tally.probePath = 'C:/tmp/probe-2.html';
  escalated.director.tally.verdict = 'restart_probe';
  assert.equal(computeNextStep(escalated).state, 'ESCALATE_HUMAN');

  // Unresolved item-level restart_probe with verdict "proceed" -> DIAGNOSTIC_PROBE (0/1), ESCALATE_HUMAN (1/1)
  const itemRestart = structuredClone(job);
  itemRestart.director.probe.restartsUsed = 0;
  itemRestart.director.probe.maxRestarts = 1;
  itemRestart.director.tally.verdict = 'proceed';
  itemRestart.director.tally.items[2].scope = 'restart_probe';
  itemRestart.director.tally.items[2].resolved = false;
  assert.equal(computeNextStep(itemRestart).state, 'DIAGNOSTIC_PROBE');
  itemRestart.director.probe.restartsUsed = 1;
  assert.equal(computeNextStep(itemRestart).state, 'ESCALATE_HUMAN');

  const exceededWithProceed = structuredClone(job);
  exceededWithProceed.director.probe.restartsUsed = 2;
  exceededWithProceed.director.probe.maxRestarts = 1;
  assert.equal(computeNextStep(exceededWithProceed).state, 'ESCALATE_HUMAN');

  // Light job with empty probe path also asks for DIAGNOSTIC_PROBE first
  const lightNoProbe = structuredClone(job);
  lightNoProbe.scope = 'light';
  lightNoProbe.director.probe.path = '';
  lightNoProbe.director.tally.items = [];
  assert.equal(computeNextStep(lightNoProbe).state, 'DIAGNOSTIC_PROBE');

  // 6b. Stage 6 fresh init-job after tally -> ANCHOR_BREAK_AND_CREATE (never ESCALATE_HUMAN)
  const freshAfterTally = structuredClone(job);
  const tpl = createJobTemplate({ brief: job.brief });
  freshAfterTally.finalGate = tpl.finalGate;
  freshAfterTally.creation = tpl.creation;
  freshAfterTally.creation.authorModelFamily = 'gemini';
  freshAfterTally.review = tpl.review;
  assert.equal(computeNextStep(freshAfterTally).state, 'ANCHOR_BREAK_AND_CREATE');

  // Stage 6 FINAL_GATE & AWAIT_USER_SELECTION (heavy only)
  const missingFinalGate = structuredClone(job);
  delete missingFinalGate.finalGate;
  assert.equal(computeNextStep(missingFinalGate).state, 'FINAL_GATE');

  const awaitingSelection = structuredClone(job);
  awaitingSelection.finalGate.verdict = 'ready_for_selection';
  awaitingSelection.finalGate.selection = { by: '', mode: '', selectedIds: [], blendNotes: '', userWords: '' };
  assert.equal(computeNextStep(awaitingSelection).state, 'AWAIT_USER_SELECTION');

  const partialSelection = structuredClone(job);
  partialSelection.finalGate.verdict = 'ready_for_selection';
  partialSelection.finalGate.selection = { by: 'owner' };
  assert.equal(computeNextStep(partialSelection).state, 'AWAIT_USER_SELECTION');

  const lightNoFinalGate = structuredClone(missingFinalGate);
  lightNoFinalGate.scope = 'light';
  lightNoFinalGate.review.observations.scope = 'Preserved existing navigation and layout; updated only target visit elements.';
  assert.equal(computeNextStep(lightNoFinalGate).state, 'READY_TO_PRESENT');

  // 7. ANCHOR_BREAK_AND_CREATE
  const badCreate = structuredClone(job);
  badCreate.creation.slopFlags.tracked_caps_eyebrows = true;
  assert.equal(computeNextStep(badCreate).state, 'ANCHOR_BREAK_AND_CREATE');

  // 8. INDEPENDENT_REVIEW
  const badReview = structuredClone(job);
  badReview.review.verdict = 'pending';
  assert.equal(computeNextStep(badReview).state, 'INDEPENDENT_REVIEW');

  // 9. READY_TO_PRESENT
  assert.equal(computeNextStep(job).state, 'READY_TO_PRESENT');

  // 10. Tweak bypasses DIAGNOSTIC_PROBE and DIRECTOR_TALLY straight to APPLY_REPAIR
  const tweak = createJobTemplate({ brief: 'Fix only the spacing in this article' });
  tweak.direction.peopleProblem = 'Line spacing around the sidebar quote feels cramped on phone screens.';
  tweak.direction.defectScope = 'Adjust vertical margin above blockquote only.';
  tweak.direction.appliedLessons[0].whyItApplies = 'Improves reading rhythm inside the targeted quote block without altering layout.';
  tweak.direction.appliedLessons[0].choice = 'Set 24px top margin on quote element.';
  tweak.direction.appliedLessons[0].rejected = 'Global typography scale change.';
  const nextTweak = computeNextStep(tweak);
  assert.equal(nextTweak.scope, 'tweak');
  assert.equal(nextTweak.state, 'APPLY_REPAIR');
});

test('next carries the selected blend and owner notes into the build', (t) => {
  const dir = makeTempDir(t, 'mira-dir-blend-');
  const { job } = makeCompleteHeavyJob(t, dir);
  addPairedViews(job, dir);
  delete job.creation.targetFiles;
  Object.assign(job.finalGate.selection, {
    mode: ' Blend ', selectedIds: ['A', 'B'],
    userWords: 'Blend A and B.', blendNotes: 'Keep the doorway from A and the quick booking bar from B.',
  });

  const next = computeNextStep(job, { requirePolish: true });
  assert.equal(next.state, 'ANCHOR_BREAK_AND_CREATE');
  assert.ok(next.requiredInputs.includes('finalGate.selection.selectedIds'));
  assert.ok(next.requiredInputs.includes('finalGate.selection.blendNotes'));
  for (const instruction of [next.action, next.hostHint.multiAgent, next.hostHint.singleAgent]) {
    assert.match(instruction, /selected blend.*blendNotes/i);
    assert.doesNotMatch(instruction, /winner/i);
  }
  assert.match(next.action, /one base identity.*what each selected direction improves/i);
  assert.match(next.action, /same decision.*originals.*interactive work.*change.*recovery/i);
});

test('CLI director, director-packet, check-tally, next and brief integration work cleanly', (t) => {
  const dir = makeTempDir(t, 'mira-director-cli-');

  const listed = JSON.parse(execFileSync(process.execPath, [CLI, 'director', '--list'], { encoding: 'utf8' }));
  assert.equal(listed.length, 7);

  const routed = JSON.parse(execFileSync(process.execPath, [CLI, 'director', 'Afrobeats club night flyer', '--json'], { encoding: 'utf8' }));
  assert.equal(routed.id, 'print');
  assert.match(routed.cardText, /# Print & Physical Director/);

  // --json before positional prompt must not swallow the prompt
  const routedFlagFirst = JSON.parse(execFileSync(process.execPath, [CLI, 'director', '--json', 'Design a flyer for an Afrobeats night'], { encoding: 'utf8' }));
  assert.equal(routedFlagFirst.id, 'print');

  const briefOut = JSON.parse(execFileSync(process.execPath, [CLI, 'brief', 'Afrobeats club night flyer', '--json'], { encoding: 'utf8' }));
  assert.equal(briefOut.director.id, 'print');
  assert.ok(briefOut.markdown.length < 18000, `brief markdown exceeded 18000 chars: ${briefOut.markdown.length}`);
  assert.match(briefOut.markdown, /directors\/print\.md/);

  const jobFile = path.join(dir, 'job.json');
  const packetFile = path.join(dir, 'packet.json');
  const job = makeCompleteHeavyJob(t, makeTempDir(t, 'mira-dir-proof-')).job;
  fs.writeFileSync(jobFile, JSON.stringify(job, null, 2));

  const packetRes = spawnSync(process.execPath, [CLI, 'director-packet', jobFile, '--out', packetFile], { encoding: 'utf8' });
  assert.equal(packetRes.status, 0, packetRes.stderr);
  const packet = JSON.parse(fs.readFileSync(packetFile, 'utf8'));
  assert.equal('creation' in packet, false);
  assert.equal('review' in packet, false);

  // Inside-repo output must be blocked
  const insideRepo = spawnSync(process.execPath, [CLI, 'director-packet', jobFile, '--out', path.join(REPO_ROOT, 'private-packet.json')], { encoding: 'utf8' });
  assert.notEqual(insideRepo.status, 0);
  assert.match(insideRepo.stderr, /outside/i);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'private-packet.json')), false);

  const tallyRes = spawnSync(process.execPath, [CLI, 'check-tally', jobFile], { encoding: 'utf8' });
  assert.equal(tallyRes.status, 0, tallyRes.stderr);
  assert.equal(JSON.parse(tallyRes.stdout).ok, true);

  const nextRes = spawnSync(process.execPath, [CLI, 'next', jobFile], { encoding: 'utf8' });
  assert.equal(nextRes.status, 0, nextRes.stderr);
  assert.equal(JSON.parse(nextRes.stdout).state, 'READY_TO_PRESENT');
});
