import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './lib/evidence.mjs';
import { hasBrowser } from './lib/browser.mjs';
import {
  CRAFT_POLISH_CHECKLIST,
  MAX_POLISH_PASSES,
  composeViewportSheet,
  buildPolishPacket,
  checkPolish,
} from './lib/craft-polish.mjs';
import {
  addDecoy,
  prepareCanaryLineup,
  gradeCanaryLineup,
} from './lib/decoy-pool.mjs';
import {
  DIRECTORS_DIR,
  listDirectors,
  loadDirectorCard,
  computeNextStep,
} from './lib/director.mjs';
import { checkFinalGate } from './lib/final-gate.mjs';
import { verifyReceipt } from './lib/verify.mjs';
import { buildPortableBrief } from './lib/brief.mjs';
import {
  PNG_SIGNATURE, sha256, makeTempDir, writePngFile, parsePngChunks, execCli,
  makeChecklist, makeCompleteHeavyJob, makeValidDomPolish, addPairedViews,
} from './phase4-fixture.mjs';

const browser = await hasBrowser();

// ---------------------------------------------------------------------------
// 1. Pure-Node composeViewportSheet
// ---------------------------------------------------------------------------

test('1.1 composeViewportSheet stitches RGBA+tEXt and RGB+iTXt into clean metadata-free PNG with exact geometry and sha256', (t) => {
  const dir = makeTempDir(t, 'mira-p4-sheet-');
  const leftPath = writePngFile(path.join(dir, 'left-390.png'), {
    width: 390,
    height: 200,
    colorType: 6,
    shade: 60,
    extraChunks: [['tEXt', Buffer.from('Comment\0private-mobile-builder-note', 'latin1')]],
  });
  const rightPath = writePngFile(path.join(dir, 'right-1440.png'), {
    width: 1440,
    height: 260,
    colorType: 2,
    shade: 180,
    extraChunks: [['iTXt', Buffer.from('Description\0\0\0\0\0private-desktop-utf8-note', 'utf8')]],
  });

  // Confirm fixtures actually carry metadata chunks before stitching.
  assert.ok(parsePngChunks(fs.readFileSync(leftPath)).chunkTypes.includes('tEXt'));
  assert.ok(parsePngChunks(fs.readFileSync(rightPath)).chunkTypes.includes('iTXt'));

  const outPath = path.join(dir, 'sheet.png');
  const res = composeViewportSheet(leftPath, rightPath, outPath, { gap: 24, padding: 16 });

  assert.equal(res.ok, true);
  assert.equal(res.outPath, path.resolve(outPath));
  assert.equal(res.width, 16 * 2 + 390 + 24 + 1440);
  assert.equal(res.width, 1886);
  assert.equal(res.height, 16 * 2 + 260);
  assert.equal(res.height, 292);
  assert.deepEqual(res.left, { width: 390, height: 200 });
  assert.deepEqual(res.right, { width: 1440, height: 260 });

  const outBytes = fs.readFileSync(outPath);
  const parsed = parsePngChunks(outBytes);
  assert.equal(parsed.width, 1886);
  assert.equal(parsed.height, 292);
  assert.deepEqual(parsed.chunkTypes, ['IHDR', 'miSH', 'IDAT', 'IEND']);
  assert.equal(parsed.chunkTypes.includes('tEXt'), false);
  assert.equal(parsed.chunkTypes.includes('iTXt'), false);
  assert.equal(res.sha256, sha256(outBytes));
});

test('1.2 composeViewportSheet output integrates cleanly into prepareCanaryLineup and gradeCanaryLineup', (t) => {
  const dir = makeTempDir(t, 'mira-p4-canary-');
  const leftPath = writePngFile(path.join(dir, 'mobile-390.png'), { width: 390, height: 200, colorType: 6, shade: 50 });
  const rightPath = writePngFile(path.join(dir, 'desktop-1440.png'), { width: 1440, height: 260, colorType: 2, shade: 160 });
  const sheetPath = path.join(dir, 'paired-sheet.png');
  const composed = composeViewportSheet(leftPath, rightPath, sheetPath, { gap: 24, padding: 16 });
  assert.equal(composed.ok, true);

  const decoyDir = path.join(dir, 'decoy-pool');
  const decoyImg = writePngFile(path.join(dir, 'slop-decoy.png'), { width: 1886, height: 292, colorType: 2, shade: 210 });
  const added = addDecoy({
    imagePath: decoyImg,
    decoyDir,
    decoyId: 'slop-paired-01',
    medium: 'web',
    niche: 'vinyl listening bar',
    reason: 'Generic purple card grid with placeholder stock hero photography.',
    by: 'owner',
    tags: ['card-grid', 'stock'],
  });
  assert.equal(added.ok, true);

  const runDir = path.join(dir, 'canary-run');
  const prep = prepareCanaryLineup({
    candidateImages: [sheetPath],
    decoyDir,
    outDir: runDir,
    medium: 'web',
    niche: 'vinyl listening bar',
    decoyCount: 1,
    seed: 'phase4-paired-sheet',
  });
  assert.equal(prep.ok, true);
  assert.deepEqual(prep.counts, { candidates: 1, leaders: 0, decoys: 1, total: 2 });

  const key = JSON.parse(fs.readFileSync(prep.keyPath, 'utf8'));
  const ballot = JSON.parse(fs.readFileSync(prep.ballotPath, 'utf8'));
  for (let i = 0; i < key.slots.length; i++) {
    if (key.slots[i].role === 'candidate') {
      ballot.slots[i].verdict = 'pass';
      ballot.slots[i].aiTells = [];
      ballot.slots[i].evidence = 'Both 390px and 1440px panels show clear doorway hierarchy with zero overlap.';
    } else {
      ballot.slots[i].verdict = 'fail';
      ballot.slots[i].aiTells = ['Repeating purple icon cards with generic placeholder labels.'];
      ballot.slots[i].evidence = 'Synthetic gradient card strip lacks any real room photography or hours.';
    }
  }
  fs.writeFileSync(prep.ballotPath, JSON.stringify(ballot, null, 2));

  const graded = gradeCanaryLineup(runDir);
  assert.equal(graded.ok, true, JSON.stringify(graded.errors));
  assert.equal(graded.canaryChecked, true);
  assert.equal(graded.canaryPassedDecoy, false);
  assert.equal(graded.candidates.length, 1);
  assert.equal(graded.candidates[0].verdict, 'pass');
  assert.equal(graded.decoys.length, 1);
  assert.equal(graded.decoys[0].verdict, 'fail');
});

test('1.3 composeViewportSheet rejects missing, corrupt, non-PNG, negative gap, and outPath === leftPngPath', (t) => {
  const dir = makeTempDir(t, 'mira-p4-sheet-err-');
  const validLeft = writePngFile(path.join(dir, 'left.png'), { width: 32, height: 32 });
  const validRight = writePngFile(path.join(dir, 'right.png'), { width: 32, height: 32 });
  const outPath = path.join(dir, 'out.png');

  // Missing input
  assert.throws(
    () => composeViewportSheet(path.join(dir, 'does-not-exist.png'), validRight, outPath),
    /existing regular file/i,
  );

  // Corrupt PNG (valid signature + truncated/bad chunk)
  const corruptPath = path.join(dir, 'corrupt.png');
  fs.writeFileSync(corruptPath, Buffer.concat([PNG_SIGNATURE, Buffer.from([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 1, 2, 3])]));
  assert.throws(
    () => composeViewportSheet(corruptPath, validRight, outPath),
    /truncated|invalid|CRC/i,
  );

  // Non-PNG input
  const nonPngPath = path.join(dir, 'notes.txt');
  fs.writeFileSync(nonPngPath, 'not a png image at all');
  assert.throws(
    () => composeViewportSheet(validLeft, nonPngPath, outPath),
    /invalid PNG signature/i,
  );

  // Negative gap
  assert.throws(
    () => composeViewportSheet(validLeft, validRight, outPath, { gap: -4 }),
    /non-negative integer/i,
  );

  // outPath === leftPngPath
  assert.throws(
    () => composeViewportSheet(validLeft, validRight, validLeft),
    /must not overwrite an input render/i,
  );
});

// ---------------------------------------------------------------------------
// 2. buildPolishPacket & checkPolish
// ---------------------------------------------------------------------------

test('2.1 buildPolishPacket emits all 7 checklist items, Stage 4 KEEP/KILL items, selectedIds, and maxPolishPasses', (t) => {
  const dir = makeTempDir(t, 'mira-p4-packet-');
  const { job } = makeCompleteHeavyJob(t, dir);

  const packet = buildPolishPacket(job);
  assert.equal(MAX_POLISH_PASSES, 2);
  assert.equal(packet.maxPolishPasses, 2);
  assert.equal(packet.checklist.length, 7);
  assert.deepEqual(
    packet.checklist.map((c) => c.id),
    CRAFT_POLISH_CHECKLIST.map((c) => c.id),
  );
  assert.equal(packet.keepFacts.length, 1);
  assert.equal(packet.keepFacts[0].verdict, 'keep');
  assert.equal(packet.keepFacts[0].locus, 'event date and door time');
  assert.equal(packet.killBans.length, 1);
  assert.equal(packet.killBans[0].verdict, 'kill');
  assert.match(packet.killBans[0].banRule, /neon stock overlays/i);
  assert.deepEqual(packet.selectedIds, ['A']);
  assert.ok(packet.beforeRenderPaths.length >= 1);
});

test('2.2 checkPolish rejects all invalid polish pass mutations', (t) => {
  const dir = makeTempDir(t, 'mira-p4-polish-fail-');
  const { job } = makeCompleteHeavyJob(t, dir);
  const { mobilePng, desktopPng, beforeSha, afterSha, polish } = makeValidDomPolish(dir);
  const mobilePng2 = writePngFile(path.join(dir, 'mobile-390-b.png'), { width: 390, height: 844, shade: 75 });
  const desktopPng2 = writePngFile(path.join(dir, 'desktop-1440-b.png'), { width: 1440, height: 900, shade: 145 });
  const rasterFull = writePngFile(path.join(dir, 'poster-1080.png'), { width: 1080, height: 1350, shade: 95 });
  job.creation.polish = polish;

  assert.equal(checkPolish(job).ok, true, JSON.stringify(checkPolish(job).failures));

  const mutations = [
    ['passesUsed: 0', (j) => { j.creation.polish.passesUsed = 0; }, /passesUsed/i],
    ['passesUsed: 3', (j) => { j.creation.polish.passesUsed = 3; }, /passesUsed/i],
    ['dom missing mobile view (1440px only)', (j) => { j.creation.polish.inspectedViews = [desktopPng, desktopPng2]; }, /mobile PNG/i],
    ['dom missing desktop view (390px only)', (j) => { j.creation.polish.inspectedViews = [mobilePng, mobilePng2]; }, /desktop PNG/i],
    ['duplicate inspectedViews pointing to same file (dom)', (j) => {
      j.creation.polish.inspectedViews = [desktopPng, path.join(dir, '.', path.basename(desktopPng))];
    }, /mobile PNG/i],
    ['duplicate inspectedViews pointing to same file (raster)', (j) => {
      j.director.id = 'print';
      j.director.proofLane = 'raster';
      j.creation.polish.inspectedViews = [rasterFull, path.join(dir, '.', path.basename(rasterFull))];
    }, /distinct scales/i],
    ['defectsFound > 0 with unchanged artifact sha256', (j) => {
      j.creation.polish.beforeArtifactSha256 = afterSha;
    }, /not modified/i],
    ['artifactPath bytes mismatch afterArtifactSha256', (j) => {
      j.creation.polish.afterArtifactSha256 = beforeSha;
    }, /does not match the live artifactPath/i],
    ['missing 1 of 7 checklist booleans', (j) => {
      delete j.creation.polish.checklist.zeroRedundantLabels;
    }, /checklist\.zeroRedundantLabels/i],
    ['defectsFound empty with boilerplate cleanEvidence', (j) => {
      j.creation.polish.defectsFound = [];
      j.creation.polish.cleanEvidence = 'Looks good to me';
    }, /cleanEvidence/i],
    ['keepsPreserved: false', (j) => {
      j.creation.polish.keepsPreserved = false;
    }, /keepsPreserved/i],
  ];

  for (const [label, mutate, pattern] of mutations) {
    const copy = structuredClone(job);
    mutate(copy);
    const res = checkPolish(copy);
    assert.equal(res.ok, false, `Expected checkPolish failure for: ${label}`);
    assert.match(res.failures.join('\n'), pattern, `Unexpected failure message for: ${label}`);
    if (label.startsWith('duplicate inspectedViews')) {
      assert.equal(res.summary.inspectedCount, 1, `Duplicate real file should deduplicate to 1 view (${label})`);
    }
  }
});

test('2.3 checkPolish passes valid dom pass (with fixed defect) and valid raster pass (clean with concrete evidence)', (t) => {
  const dir = makeTempDir(t, 'mira-p4-polish-pass-');
  const { job } = makeCompleteHeavyJob(t, dir);

  // Valid dom polish pass
  const { polish: domPolish } = makeValidDomPolish(dir);
  job.creation.polish = domPolish;
  const domRes = checkPolish(job);
  assert.equal(domRes.ok, true, JSON.stringify(domRes.failures));
  assert.equal(domRes.stage, 'polish');
  assert.equal(domRes.summary.passesUsed, 1);
  assert.equal(domRes.summary.defectsFixed, 1);
  assert.equal(domRes.summary.inspectedCount, 2);

  // Valid raster polish pass (1080x1350 full-res + 390x488 thumb, clean pass)
  const rasterJob = structuredClone(job);
  rasterJob.director.id = 'print';
  rasterJob.director.proofLane = 'raster';
  const fullPng = writePngFile(path.join(dir, 'poster-1080x1350.png'), { width: 1080, height: 1350, shade: 85 });
  const thumbPng = writePngFile(path.join(dir, 'poster-thumb-390x488.png'), { width: 390, height: 488, shade: 85 });
  const posterSha = sha256(fs.readFileSync(fullPng));
  rasterJob.creation.targetFiles = fullPng;
  rasterJob.creation.polish = {
    required: true,
    passesUsed: 1,
    inspectedViews: [fullPng, thumbPng],
    artifactPath: fullPng,
    beforeArtifactSha256: posterSha,
    afterArtifactSha256: posterSha,
    checklist: makeChecklist(),
    defectsFound: [],
    cleanEvidence: 'Inspected 1080x1350 native poster and 390x488 thumb: headline leads cleanly and street address is crisp.',
    keepsPreserved: true,
    verdict: 'pass',
  };
  const rasterRes = checkPolish(rasterJob);
  assert.equal(rasterRes.ok, true, JSON.stringify(rasterRes.failures));
  assert.equal(rasterRes.summary.passesUsed, 1);
  assert.equal(rasterRes.summary.defectsFixed, 0);
  assert.equal(rasterRes.summary.inspectedCount, 2);
});

// ---------------------------------------------------------------------------
// 3. computeNextStep WINNER_POLISH transition
// ---------------------------------------------------------------------------

test('3.1 computeNextStep preserves READY_TO_PRESENT without polish.required, gates on WINNER_POLISH when pending, and resumes READY_TO_PRESENT when passing', (t) => {
  const dir = makeTempDir(t, 'mira-p4-next-');
  const { job } = makeCompleteHeavyJob(t, dir);

  // Backward compatibility: without creation.polish.required -> READY_TO_PRESENT
  delete job.creation.polish;
  assert.equal(computeNextStep(job).state, 'READY_TO_PRESENT');

  // Pending required polish -> WINNER_POLISH
  addPairedViews(job, dir);
  const pendingPolish = structuredClone(job);
  pendingPolish.creation.polish = { required: true, passesUsed: 0, verdict: 'pending' };
  const nextPending = computeNextStep(pendingPolish);
  assert.equal(nextPending.state, 'WINNER_POLISH');
  assert.ok(nextPending.blockers.length >= 1);

  // Passing required polish -> READY_TO_PRESENT
  const passingPolish = structuredClone(job);
  const { polish } = makeValidDomPolish(dir, { required: true });
  passingPolish.creation.polish = polish;
  assert.equal(checkPolish(passingPolish).ok, true, JSON.stringify(checkPolish(passingPolish).failures));
  assert.equal(computeNextStep(passingPolish).state, 'READY_TO_PRESENT');
});

// ---------------------------------------------------------------------------
// 4. checkFinalGate with requirePairedViews
// ---------------------------------------------------------------------------

test('4.1 checkFinalGate handles paired-view warnings, strict requirePairedViews, composed sheets, and anti-spoofing', (t) => {
  const dir = makeTempDir(t, 'mira-p4-fg-paired-');
  const { job, comps } = makeCompleteHeavyJob(t, dir);

  const mobileA = writePngFile(path.join(dir, 'a-390.png'), { width: 390, height: 844, shade: 60 });
  const desktopA = writePngFile(path.join(dir, 'a-1440.png'), { width: 1440, height: 900, shade: 120 });
  const mobileB = writePngFile(path.join(dir, 'b-390.png'), { width: 390, height: 844, shade: 65 });
  const desktopB = writePngFile(path.join(dir, 'b-1440.png'), { width: 1440, height: 900, shade: 125 });
  const mobileC = writePngFile(path.join(dir, 'c-390.png'), { width: 390, height: 844, shade: 70 });
  const desktopC = writePngFile(path.join(dir, 'c-1440.png'), { width: 1440, height: 900, shade: 130 });

  // Direction A has ONLY a 1440px PNG alongside its verified HTML target; B and C have paired PNGs.
  job.finalGate.directions[0].renderPaths = [comps[0].targetFiles, desktopA];
  job.finalGate.directions[1].renderPaths = [comps[1].targetFiles, mobileB, desktopB];
  job.finalGate.directions[2].renderPaths = [comps[2].targetFiles, mobileC, desktopC];

  // Default (requirePairedViews: false): passes with a warning (backward compat)
  const defaultRes = checkFinalGate(job);
  assert.equal(defaultRes.ok, true, JSON.stringify(defaultRes.failures));
  assert.equal(defaultRes.summary.pairedViewsChecked, false);
  assert.ok(defaultRes.warnings.some((w) => /Direction "A".*paired mobile\+desktop views/i.test(w)));

  // Strict (requirePairedViews: true): fails in judgeFailures
  const strictFail = checkFinalGate(job, { requirePairedViews: true });
  assert.equal(strictFail.ok, false);
  assert.equal(strictFail.summary.pairedViewsChecked, false);
  assert.ok(strictFail.judgeFailures.some((f) => /Direction "A".*paired mobile\+desktop views/i.test(f)));

  // Adding a 390px PNG to direction A passes requirePairedViews: true
  const withMobile = structuredClone(job);
  withMobile.finalGate.directions[0].renderPaths = [comps[0].targetFiles, mobileA, desktopA];
  const pairedPass = checkFinalGate(withMobile, { requirePairedViews: true });
  assert.equal(pairedPass.ok, true, JSON.stringify(pairedPass.failures));
  assert.equal(pairedPass.summary.pairedViewsChecked, true);

  // A sheet is for presentation. The two source captures are still required.
  const sheetPath = path.join(dir, 'direction-a-sheet.png');
  const composed = composeViewportSheet(mobileA, desktopA, sheetPath, { gap: 24, padding: 16 });
  assert.ok(composed.width >= 1600);
  const withSheet = structuredClone(job);
  withSheet.finalGate.directions[0].renderPaths = [comps[0].targetFiles, sheetPath];
  const sheetPass = checkFinalGate(withSheet, { requirePairedViews: true });
  assert.equal(sheetPass.ok, false);
  assert.equal(sheetPass.summary.pairedViewsChecked, false);

  // Anti-spoof: a lone 1920px desktop PNG named desktop-1920.png MUST NOT pass requirePairedViews: true
  const wideDesktop = writePngFile(path.join(dir, 'desktop-1920.png'), { width: 1920, height: 1080, shade: 135 });
  const spoofJob = structuredClone(job);
  spoofJob.finalGate.directions[0].renderPaths = [comps[0].targetFiles, wideDesktop];
  const spoofRes = checkFinalGate(spoofJob, { requirePairedViews: true });
  assert.equal(spoofRes.ok, false);
  assert.equal(spoofRes.summary.pairedViewsChecked, false);
  assert.ok(spoofRes.judgeFailures.some((f) => /Direction "A".*paired mobile\+desktop views/i.test(f)));
});

// ---------------------------------------------------------------------------
// 5. CLI tests (execFileSync(process.execPath, [MIRA_CLI, ...]))
// ---------------------------------------------------------------------------

test('5.1 CLI compose-sheet happy path and exit 2 on extra positional or bad --gap', (t) => {
  const dir = makeTempDir(t, 'mira-p4-cli-sheet-');
  const left = writePngFile(path.join(dir, 'left.png'), { width: 390, height: 200, colorType: 6 });
  const right = writePngFile(path.join(dir, 'right.png'), { width: 1440, height: 260, colorType: 2 });
  const out = path.join(dir, 'sheet.png');

  const ok = execCli(['compose-sheet', left, right, '--out', out, '--gap', '24', '--padding', '16']);
  assert.equal(ok.status, 0, ok.stderr);
  const parsed = JSON.parse(ok.stdout);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.width, 1886);
  assert.equal(parsed.height, 292);
  assert.equal(fs.existsSync(out), true);

  // Extra positional -> exit 2
  const extraPos = execCli(['compose-sheet', left, right, out, '--out', path.join(dir, 'extra.png')]);
  assert.equal(extraPos.status, 2);

  // Bad --gap (negative and non-numeric) -> exit 2
  const negGap = execCli(['compose-sheet', left, right, '--out', path.join(dir, 'bad1.png'), '--gap', '-4']);
  assert.equal(negGap.status, 2);
  const nanGap = execCli(['compose-sheet', left, right, '--out', path.join(dir, 'bad2.png'), '--gap', 'wide']);
  assert.equal(nanGap.status, 2);
});

test('5.2 CLI polish-packet stdout, --out, and exit 2 on extra positional', (t) => {
  const dir = makeTempDir(t, 'mira-p4-cli-packet-');
  const { job } = makeCompleteHeavyJob(t, dir);
  const jobFile = path.join(dir, 'job.json');
  fs.writeFileSync(jobFile, JSON.stringify(job, null, 2));

  // stdout
  const stdoutRes = execCli(['polish-packet', jobFile]);
  assert.equal(stdoutRes.status, 0, stdoutRes.stderr);
  const stdoutPacket = JSON.parse(stdoutRes.stdout);
  assert.equal(stdoutPacket.checklist.length, 7);
  assert.equal(stdoutPacket.maxPolishPasses, 2);
  assert.deepEqual(stdoutPacket.selectedIds, ['A']);

  // --out
  const outFile = path.join(dir, 'polish-packet.json');
  const outRes = execCli(['polish-packet', jobFile, '--out', outFile]);
  assert.equal(outRes.status, 0, outRes.stderr);
  assert.equal(JSON.parse(outRes.stdout).ok, true);
  const writtenPacket = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  assert.equal(writtenPacket.checklist.length, 7);

  // extra positional -> exit 2
  const extraRes = execCli(['polish-packet', jobFile, path.join(dir, 'extra.json')]);
  assert.equal(extraRes.status, 2);
});

test('5.3 CLI check-polish exits 0 on valid job, 1 on failing job, and 2 on unknown flag', (t) => {
  const dir = makeTempDir(t, 'mira-p4-cli-check-polish-');
  const { job } = makeCompleteHeavyJob(t, dir);
  const { polish } = makeValidDomPolish(dir);

  const validJobFile = path.join(dir, 'valid-job.json');
  const validJob = structuredClone(job);
  validJob.creation.polish = polish;
  fs.writeFileSync(validJobFile, JSON.stringify(validJob, null, 2));

  const passRes = execCli(['check-polish', validJobFile]);
  assert.equal(passRes.status, 0, passRes.stderr);
  assert.equal(JSON.parse(passRes.stdout).ok, true);

  const badJobFile = path.join(dir, 'bad-job.json');
  const badJob = structuredClone(validJob);
  badJob.creation.polish.keepsPreserved = false;
  fs.writeFileSync(badJobFile, JSON.stringify(badJob, null, 2));

  const failRes = execCli(['check-polish', badJobFile]);
  assert.equal(failRes.status, 1);
  assert.equal(JSON.parse(failRes.stdout).ok, false);

  const unknownFlagRes = execCli(['check-polish', validJobFile, '--unknown-flag']);
  assert.equal(unknownFlagRes.status, 2);
});

test('5.4 CLI check-creation --require-polish exits 1 when polish missing and 0 when valid', (t) => {
  const dir = makeTempDir(t, 'mira-p4-cli-creation-');
  const { job } = makeCompleteHeavyJob(t, dir);

  addPairedViews(job, dir);
  const noPolishFile = path.join(dir, 'no-polish.json');
  delete job.creation.polish;
  fs.writeFileSync(noPolishFile, JSON.stringify(job, null, 2));

  const missingRes = execCli(['check-creation', noPolishFile, '--require-polish']);
  assert.equal(missingRes.status, 1);
  assert.equal(JSON.parse(missingRes.stdout).ok, false);

  const withPolish = structuredClone(job);
  withPolish.creation.polish = makeValidDomPolish(dir).polish;
  const withPolishFile = path.join(dir, 'with-polish.json');
  fs.writeFileSync(withPolishFile, JSON.stringify(withPolish, null, 2));

  const passRes = execCli(['check-creation', withPolishFile, '--require-polish']);
  assert.equal(passRes.status, 0, passRes.stderr);
  assert.equal(JSON.parse(passRes.stdout).ok, true);
});

test('5.5 CLI check-final-gate --require-paired-views exits 1 on desktop-only dom slot and 0 on paired views', (t) => {
  const dir = makeTempDir(t, 'mira-p4-cli-fg-');
  const { job, comps } = makeCompleteHeavyJob(t, dir);
  addPairedViews(job, dir);
  const [mobileA, desktopA] = job.finalGate.directions[0].renderPaths.splice(1);
  job.finalGate.directions[0].renderPaths.push(desktopA);
  const desktopOnlyFile = path.join(dir, 'desktop-only.json');
  fs.writeFileSync(desktopOnlyFile, JSON.stringify(job, null, 2));

  const failRes = execCli(['check-final-gate', desktopOnlyFile, '--require-paired-views']);
  assert.equal(failRes.status, 1);
  assert.equal(JSON.parse(failRes.stdout).ok, false);

  const pairedJob = structuredClone(job);
  pairedJob.finalGate.directions[0].renderPaths = [comps[0].targetFiles, mobileA, desktopA];
  const pairedFile = path.join(dir, 'paired.json');
  fs.writeFileSync(pairedFile, JSON.stringify(pairedJob, null, 2));

  const passRes = execCli(['check-final-gate', pairedFile, '--require-paired-views']);
  assert.equal(passRes.status, 0, passRes.stderr);
  const passJson = JSON.parse(passRes.stdout);
  assert.equal(passJson.ok, true);
  assert.equal(passJson.summary.pairedViewsChecked, true);
});

test('5.6 CLI verify --scheme sepia exits 2 and verify --browser --scheme light writes valid single-scheme receipt', (t) => {
  const dir = makeTempDir(t, 'mira-p4-cli-verify-');
  const htmlDir = path.join(dir, 'site');
  fs.mkdirSync(htmlDir, { recursive: true });
  fs.writeFileSync(path.join(htmlDir, 'index.html'), [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Blue Door Vinyl Bar</title>',
    '<style>',
    'body { margin: 0; font-family: Georgia, serif; background: #ffffff; color: #111111; line-height: 1.5; }',
    'main { max-width: 62ch; margin: 0 auto; padding: 24px 16px; }',
    'h1 { margin: 0 0 12px; font-size: 2rem; line-height: 1.15; }',
    'p { margin: 0 0 16px; font-size: 1rem; }',
    '</style>',
    '</head>',
    '<body>',
    '<main id="visit">',
    '<h1>Blue Door Vinyl Bar</h1>',
    '<p id="hours">Open Tuesday through Sunday from 8:00 PM at 412 Erie Street.</p>',
    '</main>',
    '</body>',
    '</html>',
  ].join('\n'));

  // Invalid scheme MUST exit 2 regardless of browser availability
  const badScheme = execCli(['verify', htmlDir, '--browser', '--scheme', 'sepia']);
  assert.equal(badScheme.status, 2);
  assert.match(badScheme.stderr, /Invalid --scheme/i);

  if (!browser) return;
  const dark = execCli(['verify', htmlDir, '--scheme', 'dark']);
  assert.equal(dark.status, 0, dark.stderr);
  assert.equal(JSON.parse(dark.stdout).browser.requestedScheme, 'dark');


  const receiptPath = path.join(dir, 'light-receipt.json');
  const res = execCli(['verify', htmlDir, '--browser', '--scheme', 'light', '--receipt', receiptPath]);
  assert.equal(res.status, 0, `${res.stderr}\n${res.stdout}`);
  assert.equal(fs.existsSync(receiptPath), true);

  const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
  assert.equal(receipt.ok, true);
  assert.equal(receipt.browser.requestedScheme, 'light');
  assert.deepEqual(Object.keys(receipt.browser.schemes), ['light']);

  const verified = verifyReceipt(receiptPath, htmlDir, { requireBrowser: true });
  assert.equal(verified.ok, true, JSON.stringify(verified.failures));
});

// ---------------------------------------------------------------------------
// 6. Doc & invariant guard tests
// ---------------------------------------------------------------------------

test('6.1 All 7 directors/*.md stay <= 80 lines & <= 3200 chars with required headings and anti-sterilization/polish guidance', () => {
  const directors = listDirectors(DIRECTORS_DIR);
  assert.equal(directors.length, 7);

  for (const d of directors) {
    assert.ok(d.lines <= 80, `${d.id}.md exceeds 80 lines (${d.lines})`);
    assert.ok(d.chars <= 3200, `${d.id}.md exceeds 3200 chars (${d.chars})`);
    const loaded = loadDirectorCard(d.id, DIRECTORS_DIR);
    assert.match(loaded.content, /## Field Laws/, `${d.id}.md missing ## Field Laws`);
    assert.match(loaded.content, /## Slop Blacklist/, `${d.id}.md missing ## Slop Blacklist`);
    assert.match(loaded.content, /## Hard Fails/, `${d.id}.md missing ## Hard Fails`);
    assert.match(loaded.content, /## Proof Captures/, `${d.id}.md missing ## Proof Captures`);
    assert.match(loaded.content, /## Tally Rules/, `${d.id}.md missing ## Tally Rules`);
    assert.match(loaded.content, /anti-sterilization/i, `${d.id}.md missing anti-sterilization guidance`);
    assert.match(loaded.content, /winner polish/i, `${d.id}.md missing Winner Polish guidance`);
  }
});

test('6.2 cards/core.md stays <= 3500 chars and buildPortableBrief stays < 18000 chars across print, product-ui, and web', () => {
  const coreText = fs.readFileSync(path.join(REPO_ROOT, 'cards', 'core.md'), 'utf8').trim();
  assert.ok(coreText.length <= 3500, `cards/core.md exceeds 3500 chars (${coreText.length})`);
  assert.match(coreText, /Winner Polish/i);
  assert.match(coreText, /anti-sterilization/i);

  const briefs = [
    ['print', 'Design an Afrobeats club night flyer for a music venue'],
    ['product-ui', 'Build an inventory dispatch dashboard table for warehouse staff'],
    ['web', 'Redesign the website for a neighbourhood vinyl listening bar'],
  ];

  const overruns = [];
  for (const [expectedMedium, prompt] of briefs) {
    const res = buildPortableBrief({ brief: prompt });
    assert.equal(res.director.id, expectedMedium, `Expected ${expectedMedium} for "${prompt}"`);
    if (res.markdown.length >= 18000) {
      overruns.push(`${expectedMedium}: ${res.markdown.length} chars`);
    }
  }
  assert.equal(
    overruns.length,
    0,
    `buildPortableBrief exceeded 18000 chars (${overruns.join(', ')})`,
  );
});
