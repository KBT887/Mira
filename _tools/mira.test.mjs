import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, EVIDENCE_DIR, validateEvidence, loadAllEvidence } from './lib/evidence.mjs';
import { selectLessons, inferIndustry } from './lib/select.mjs';
import { checkDirection, checkCreation, checkReview } from './lib/gates.mjs';
import { listCards, routeCards, buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { execFileSync } from 'node:child_process';

function sampleValidLessonIds(count = 3) {
  const { videos } = loadAllEvidence(EVIDENCE_DIR);
  const out = [];
  for (const v of videos) {
    if (v.basis === 'excluded' || !v.lessons?.length) continue;
    out.push(`${v.id}#1`);
    if (out.length >= count) break;
  }
  return out;
}

function makePassingPlaceJob() {
  const ids = sampleValidLessonIds(3);
  return {
    industry: 'hospitality',
    brief: 'Redesign website for ekō hi-fi vinyl bar at 261 Pelissier St, Windsor',
    direction: {
      peopleProblem: 'First-time visitors cannot find the blue entrance door, confirm current 8pm hours, or see the Side A/Side B cocktail menu.',
      nextDecision: 'Confirm tonight hours, picture the real room, and decide whether to walk in or reserve.',
      sources: [
        { url: 'https://maps.google.com/?q=261+Pelissier+St+Windsor', observedAt: '2026-12-28', observation: 'Verified 261 Pelissier St pin, 83 photos showing blue entrance, yellow lettering, stone bar, DJ booth.', status: 'verified' },
        { url: 'https://eko519.com', observedAt: '2026-12-28', observation: 'Owner site states 8pm opening, closed Tuesdays, Side A/B menu; conflicts with tourism 5pm listing.', status: 'verified' },
      ],
      placeCheck: {
        mapsChecked: true,
        satelliteChecked: true,
        streetViewDate: '2020-09 (shows prior tenant Villains — excluded as stale)',
        currentTenantConfirmed: true,
        stockUsedAsPlaceProof: false,
        entranceObserved: true,
        interiorObserved: true,
        offeringsAndHoursVerified: true,
      },
      competitors: [
        { name: 'Bar Shiru', barObserved: 'Warm wood acoustics and clear booking cues', gapToBeat: 'Confusing group minimums on date nights' },
        { name: 'Spiritland', barObserved: 'Rich editorial room photography and schedule', gapToBeat: 'Heavy menu navigation on mobile' },
        { name: '915 Dupont', barObserved: 'Strong vinyl personality', gapToBeat: 'JS-only splash hides tonight lineup and room' },
        { name: 'Public Records', barObserved: 'Editorial poise and room detail', gapToBeat: 'Manifesto buries practical visit info' },
        { name: 'The Little Jerry', barObserved: 'Authentic Toronto vinyl bar tone', gapToBeat: 'Punts nightly records to Instagram' },
      ],
      thesis: 'Walk from Pelissier Street through the blue door straight into ekō’s red-lit vinyl room and Side A/Side B menu.',
      swapTestPassed: true,
      paletteOrigin: 'Sampled from actual entrance blue, yellow sign lettering, brick warmth, and black stone bar.',
      appliedLessons: ids.map((lessonId, idx) => ({
        lessonId,
        choice: `Applied decision ${idx + 1} to surface entrance, real room, and conflict-checked hours first`,
        rejected: 'Generic dark template with invented bar name and stock photos',
        test: 'Cold 390px viewer identifies entrance, real menu, and opening time without scrolling past fold',
      })),
    },
    creation: {
      author: 'mira',
      isNewBrand: false,
      roughs: [
        { name: 'A', skeleton: 'full-bleed-door-walkthrough-vertical', greySkeletonChecked: true },
        { name: 'B', skeleton: 'asymmetric-split-menu-and-room', greySkeletonChecked: true },
        { name: 'C', skeleton: 'editorial-broadsheet-schedule-first', greySkeletonChecked: true },
      ],
      viewports: {
        '320': { checked: true, horizontalOverflowPx: 0 },
        '390': { checked: true, horizontalOverflowPx: 0 },
        '1440': { checked: true, horizontalOverflowPx: 0 },
      },
      contrast: { minTextRatio: 5.8, minUiRatio: 3.4 },
      typography: { families: ['Fraunces', 'Instrument Sans'] },
      interactiveStates: { hover: true, focus: true, loading: true, empty: true, error: true, done: true },
      reducedMotionChecked: true,
      slopFlags: {},
    },
    review: {
      reviewer: 'quinn',
      cold390FirstChecked: true,
      firstThingSeen: 'Blue Pelissier St entrance and room interior with 8pm hours',
      purposeUnderstood: 'Downtown Windsor hi-fi cocktail and vinyl listening lounge',
      nextActionObvious: 'Check tonight hours, view Side A/B drinks, or book a table',
      factsVerifiedAgainstSources: true,
      blindBenchmarkDone: true,
      looksMachineMade: false,
      findings: [{ severity: 'minor', note: 'Wide seating photo unavailable; gap honestly disclosed', resolved: true }],
      promotedPreferences: [],
      verdict: 'pass',
    },
  };
}

test('Evidence library passes full schema, unique-ID, timestamp and privacy validation', () => {
  const res = validateEvidence(EVIDENCE_DIR, { requireVerified: true });
  assert.equal(res.ok, true, `Validation failed:\n${res.errors.join('\n')}`);
  assert.equal(res.stats.totalVideos, 287, 'Expected all 287 retained video records accounted for');
  assert.equal(res.stats.verifiedVideos, 287, 'Expected 100% of 287 videos independently verified');
  assert.ok(res.stats.activeLessons >= 700, `Expected substantial verified lesson pool, got ${res.stats.activeLessons}`);
});

test('ICM repository structure and privacy boundaries hold', () => {
  for (const rel of [
    'AGENTS.md', 'CONTEXT.md', '01_evidence/CONTEXT.md',
    '02_direction/CONTEXT.md', '02_direction/method.md',
    '03_create/CONTEXT.md', '03_create/craft.md',
    '04_review/CONTEXT.md', '04_review/review.md',
    '_shared/lesson.md', '_tools/CONTEXT.md', '_tools/mira.mjs',
  ]) {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, rel)), `Missing required ICM file: ${rel}`);
  }
  const agentsLines = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8').trim().split(/\r?\n/).length;
  assert.ok(agentsLines < 60, `AGENTS.md must stay under 60 lines (got ${agentsLines})`);
});

test('Lesson selector infers industries and returns diverse, traceable verified lessons', () => {
  assert.equal(inferIndustry('Boutique vinyl listening bar in Windsor'), 'hospitality');
  assert.equal(inferIndustry('Solo plumber mobile job tracker app'), 'trade');
  assert.equal(inferIndustry('iOS SwiftUI personal budgeting app'), 'mobile-ios');
  assert.equal(inferIndustry('Three.js interactive spatial studio portfolio'), '3d-web');

  const barSel = selectLessons({ brief: 'Boutique vinyl listening bar in Windsor', stage: 'direction', limit: 12 });
  assert.equal(barSel.count, 12);
  assert.ok(barSel.lessons.every((l) => /^[A-Za-z0-9_-]{11}#\d+$/.test(l.lessonId)));
  assert.ok(new Set(barSel.lessons.map((l) => l.topic)).size >= 4, 'Selection should span at least 4 topics');

  const logoSel = selectLessons({ brief: 'Create a timeless bakery logo and brand identity', stage: 'create', topics: ['logo', 'typography'], limit: 10 });
  assert.equal(logoSel.count, 10);
  assert.ok(logoSel.lessons.some((l) => l.topic === 'logo'));
  assert.ok(logoSel.lessons.some((l) => l.topic === 'typography'));
});

test('Direction gate RED->GREEN: catches Narrows/stock-photo/missing-Maps failures and passes evidenced place job', () => {
  const good = makePassingPlaceJob();
  assert.equal(checkDirection(good).ok, true, JSON.stringify(checkDirection(good).failures));

  // Break 1: stock photos passed off as real storefront proof (Black Sage / Narrows failure)
  const stockFail = structuredClone(good);
  stockFail.direction.placeCheck.stockUsedAsPlaceProof = true;
  assert.equal(checkDirection(stockFail).ok, false);
  assert.ok(checkDirection(stockFail).failures.some((f) => /Stock/i.test(f)));

  // Break 2: stale/unchecked Street View or missing Maps
  const mapsFail = structuredClone(good);
  mapsFail.direction.placeCheck.mapsChecked = false;
  assert.equal(checkDirection(mapsFail).ok, false);

  // Break 3: unverified/invented lesson ID
  const fakeLesson = structuredClone(good);
  fakeLesson.direction.appliedLessons[0].lessonId = 'ZZZZZZZZZZZ#99';
  assert.equal(checkDirection(fakeLesson).ok, false);

  // Break 4: tool brief promising unverified auto-sync without interruption plan
  const badTool = structuredClone(good);
  badTool.industry = 'trade';
  badTool.direction.toolCheck = { realComplaints: [], interruptionRecoveryPlan: '', unverifiedAutomationPromised: true };
  const toolRes = checkDirection(badTool);
  assert.equal(toolRes.ok, false);
  assert.ok(toolRes.failures.length >= 3);
});

test('Creation gate RED->GREEN: blocks duplicate skeletons, low contrast, missing states, and Kelvin slop bans', () => {
  const good = makePassingPlaceJob();
  assert.equal(checkCreation(good).ok, true, JSON.stringify(checkCreation(good).failures));

  // Break 1: two rough directions share same skeleton
  const dupSkel = structuredClone(good);
  dupSkel.creation.roughs[1].skeleton = dupSkel.creation.roughs[0].skeleton;
  assert.equal(checkCreation(dupSkel).ok, false);

  // Break 2: contrast 4.37:1 fails (never rounded up!)
  const lowContrast = structuredClone(good);
  lowContrast.creation.contrast.minTextRatio = 4.37;
  assert.equal(checkCreation(lowContrast).ok, false);

  // Break 3: Kelvin slop ban triggered
  const slop = structuredClone(good);
  slop.creation.slopFlags.tracked_caps_eyebrows = true;
  assert.equal(checkCreation(slop).ok, false);
});

test('Review gate RED->GREEN: blocks self-approval, unresolved blockers, and non-owner preference promotion', () => {
  const good = makePassingPlaceJob();
  assert.equal(checkReview(good).ok, true, JSON.stringify(checkReview(good).failures));

  // Break 1: Mira approves her own work
  const selfApprove = structuredClone(good);
  selfApprove.review.reviewer = 'mira';
  assert.equal(checkReview(selfApprove).ok, false);

  // Break 2: reviewer tries to promote a taste preference without Kelvin
  const badPromote = structuredClone(good);
  badPromote.review.promotedPreferences = [{ by: 'quinn', rule: 'Always use serif' }];
  assert.equal(checkReview(badPromote).ok, false);

  // Break 3: explicit owner promotion -> allowed (accepts both 'owner' and 'kelvin')
  const ownerPromote = structuredClone(good);
  ownerPromote.review.promotedPreferences = [{ by: 'owner', rule: 'Show real entrance and room first' }];
  assert.equal(checkReview(ownerPromote).ok, true);
  const kelvinPromote = structuredClone(good);
  kelvinPromote.review.promotedPreferences = [{ by: 'kelvin', rule: 'Show real entrance and room first' }];
  assert.equal(checkReview(kelvinPromote).ok, true);
});

test('Portable Playbook Cards & SKILL.md exist, stay compact, and route cleanly across disciplines', () => {
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'SKILL.md')), 'Missing drop-in SKILL.md');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'cards/CONTEXT.md')), 'Missing cards/CONTEXT.md');
  const cards = listCards();
  assert.equal(cards.length, 13, `Expected 13 portable cards (core + 01..09, 11..13), got ${cards.length}`);
  for (const c of cards) {
    assert.ok(c.chars > 200 && c.chars <= 3500, `Card ${c.id} out of compact range: ${c.chars} chars`);
  }

  assert.ok(routeCards('Create a minimal geometric logo and brand identity').some((c) => c.id === '12'));
  assert.ok(routeCards('Build an iOS SwiftUI budgeting app with Dynamic Type').some((c) => c.id === '03'));
  assert.ok(routeCards('Three.js interactive WebGL spatial studio showcase').some((c) => c.id === '01'));
  assert.ok(routeCards('Redesign a boutique vinyl listening bar in Windsor').some((c) => c.id === '13'));
  assert.ok(routeCards('Outside the box Awwwards creative agency portfolio').some((c) => c.id === '07'));
});

test('Portable brief builder & CLI work end-to-end for any LLM prompt (UI, creativity, mobile, place, tool)', () => {
  const uiBrief = buildPortableBrief({ brief: 'Design an outside-the-box creative SaaS dashboard UI with crisp micro-interactions' });
  assert.equal(uiBrief.routedCards.length, 2);
  assert.ok(uiBrief.lessonIds.length >= 6);
  assert.ok(uiBrief.markdown.includes('# Mira Creative Brief'));
  assert.ok(uiBrief.markdown.includes('check-direction'));
  assert.ok(uiBrief.markdown.length < 18000, `Brief should stay context-lean (got ${uiBrief.markdown.length} chars)`);

  const placeJob = createJobTemplate({ brief: 'Design a local bakery website on Ottawa St' });
  assert.equal(placeJob.industry, 'hospitality');
  assert.ok(placeJob.direction.placeCheck, 'Place brief must scaffold placeCheck');
  assert.equal(placeJob.direction.appliedLessons.length, 3);

  const toolJob = createJobTemplate({ brief: 'Mobile app for solo plumber field estimates offline' });
  assert.equal(toolJob.industry, 'trade');
  assert.ok(toolJob.direction.toolCheck, 'Tool brief must scaffold toolCheck');

  const cliOut = execFileSync(process.execPath, [path.join(REPO_ROOT, '_tools/mira.mjs'), 'brief', 'Design an iOS budgeting app', '--json'], { encoding: 'utf8' });
  const parsed = JSON.parse(cliOut);
  assert.equal(parsed.industry, 'mobile-ios');
  assert.ok(parsed.routedCards.includes('03'));
  assert.ok(parsed.lessonIds.length >= 6);
});
