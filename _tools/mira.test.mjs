import { checkedFlags, roughPaths, artifacts, sealReview, critique } from './proof-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { verifyStatic, writeReceipt } from './lib/verify.mjs';
import { REPO_ROOT, EVIDENCE_DIR, validateEvidence, loadAllEvidence } from './lib/evidence.mjs';
import { selectLessons, inferIndustry } from './lib/select.mjs';
import { checkDirection, checkCreation, checkReview } from './lib/gates.mjs';
import { listCards, routeCards, buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { execFileSync, spawnSync } from 'node:child_process';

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

// Unit fixture only. verify.test.mjs exercises real browser reports and failed receipts.
function sampleWebProof(t) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'mira-gates-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const targetFiles = path.join(dir, 'index.html');
  const receiptPath = path.join(dir, 'proof.json');
  fs.writeFileSync(targetFiles, '<main id="visit"><p id="hours">Opening hours</p><p id="open">Noon</p></main>');
  const reports = {};
  const interactiveChecks = { checked: 0, passed: 0, failed: 0, controls: [] };
  for (const [width, height] of [[320, 256], [390, 844], [768, 1024], [1440, 900]]) {
    reports[width] = { width, height, samples: 10, horizontalOverflowPx: 0, errors: [],
      interactiveChecks, wiring: [], minTextRatio: 21, minLargeTextRatio: null, minUiRatio: null,
      focusExpected: 0, focusChecked: 0, minFocusRatio: null };
  }
  writeReceipt({ ...verifyStatic(targetFiles), mode: 'full', browser: {
    browserStatus: 'passed', url: pathToFileURL(targetFiles).href,
    schemes: { light: reports, dark: reports }, cssStrip320OverflowPx: 0,
    interactiveChecks, selectors: critique().keepSelectors, reducedMotionVisible: true, findings: [],
  } }, receiptPath);
  return { targetFiles, receiptPath };
}

function makePassingPlaceJob(t) {
  const ids = sampleValidLessonIds(3);
  const paths = roughPaths(t);
  return sealReview({
    industry: 'hospitality',
    brief: 'Redesign website for a neighbourhood record bar',
    direction: {
      understanding: {
        whatIsCreated: 'A visit planner for a neighbourhood record bar.',
        audience: 'First-time guests checking the venue on their phones.',
        currentProblem: 'Old street photos and conflicting hours make the entrance hard to identify.',
        targetOutcome: 'Find the current entrance and confirm when the bar opens.',
        missingInfo: 'A wide photo of the seating area is unavailable.',
        successCriteria: 'Guests can point out the door and opening time at 390px without scrolling.',
      },
      peopleProblem: 'First-time visitors cannot find the blue entrance door, confirm current 8pm hours, or see the drinks menu.',
      nextDecision: 'Confirm tonight hours, picture the real room, and decide whether to walk in or reserve.',
      sources: [
        { url: 'https://maps.example.test/venue', observedAt: '2026-12-28', observation: 'Verified map pin, photos showing blue entrance, yellow lettering, stone bar, DJ booth.', status: 'verified' },
        { url: 'https://venue.example.test', observedAt: '2026-12-28', observation: 'Owner menu lists 8pm opening and Tuesday closures, conflicting with the directory listing.', status: 'verified' },
      ],
      placeCheck: {
        mapsChecked: true,
        satelliteChecked: true,
        streetViewDate: '2020-09 (shows prior tenant — excluded as stale)',
        currentTenantConfirmed: true,
        stockUsedAsPlaceProof: false,
        entranceObserved: true,
        interiorObserved: true,
        offeringsAndHoursVerified: true,
      },
      competitors: [
        { name: 'Example A', barObserved: 'Warm wood acoustics and clear booking cues', gapToBeat: 'Confusing group minimums on date nights' },
        { name: 'Example B', barObserved: 'Rich editorial room photography and schedule', gapToBeat: 'Heavy menu navigation on mobile' },
        { name: 'Example C', barObserved: 'Strong vinyl personality', gapToBeat: 'JS-only splash hides tonight lineup and room' },
        { name: 'Example D', barObserved: 'Editorial poise and room detail', gapToBeat: 'Manifesto buries practical visit info' },
        { name: 'Example E', barObserved: 'Authentic neighbourhood vinyl bar tone', gapToBeat: 'Punts nightly records to Instagram' },
      ],
      modernReferences: {
        scrapedLeaders: [
          { url: 'https://leader-a.example.test', typographyObserved: 'Modern grotesque sans + tabular numerals', whyItWorks: 'Real room photo and tonight hours sit above fold with 1 primary action.', whatNotToCopy: 'Do not copy brand name or cocktail list.' },
          { url: 'https://leader-b.example.test', typographyObserved: 'Crisp display sans paired with clean UI body', whyItWorks: 'Fast mobile sticky visit bar and real menu clarity.', whatNotToCopy: 'Do not copy exact grid or photography.' },
        ],
        visualReferences: [
          { source: 'local-design-library', titleOrQuery: 'dark venue minimal', takeaway: 'Clean layered obsidian cards with crisp hairline borders.' },
          { source: 'mobbin-mcp', titleOrQuery: 'ios hospitality booking sheet', takeaway: 'One-thumb bottom bar and unmistakable active time pills.' },
        ],
        uiLibraries: [
          { library: 'transitions.dev + GSAP', stack: 'html', use: 'Subtle reveal and tactile focus transitions in plain CSS/JS', licenseNote: 'Commercial use permitted; no React added' },
        ],
        aestheticEraCheck: 'Contemporary 2026 hospitality UI with modern sans pairing and real photography; zero antique print defaults.',
      },
      thesis: 'Walk from the street through the blue door straight into the red-lit vinyl room and drinks menu.',
      swapTestPassed: true,
      paletteOrigin: 'Sampled from actual entrance blue, yellow sign lettering, brick warmth, and black stone bar.',
      appliedLessons: ids.map((lessonId, idx) => ({
        lessonId,
        whyItApplies: [
          'Older photos show a different tenant at the same door.',
          'The directory lists earlier hours than the owner confirms.',
          'Guests need to see the seating before deciding whether to reserve.',
        ][idx],
        choice: `Applied decision ${idx + 1} to surface entrance, real room, and conflict-checked hours first`,
        rejected: 'Generic dark template with invented bar name and stock photos',
        test: 'Cold 390px viewer identifies entrance, real menu, and opening time without scrolling past fold',
      })),
    },
    creation: {
      author: 'mira',
      isNewBrand: false,
      roughs: [
        { name: 'A', skeleton: 'full-bleed-door-walkthrough-vertical', greySkeletonChecked: true,
          weakness: 'A long walkthrough could bury the opening time.',
          sequence: 'walk in, listen, book', unitOfInteraction: 'guided tour', divisionOfLabour: 'venue sets order', entryPoint: 'front door', commitmentPoint: 'reserve' },
        { name: 'B', skeleton: 'asymmetric-split-menu-and-room', greySkeletonChecked: true,
          weakness: 'The split view leaves too little room for the menu on a phone.',
          sequence: 'compare, choose, order', unitOfInteraction: 'side-by-side', divisionOfLabour: 'guest compares', entryPoint: 'menu', commitmentPoint: 'order' },
        { name: 'C', skeleton: 'editorial-broadsheet-schedule-first', greySkeletonChecked: true,
          weakness: 'The schedule pushes the entrance photo below the fold.',
          sequence: 'scan, filter, save', unitOfInteraction: 'schedule', divisionOfLabour: 'filter by date', entryPoint: 'lineup', commitmentPoint: 'save date' },
      ].map((rough, i) => ({ ...rough, skeletonPath: paths[i] })),
      directionChallenge: {
        chosenRough: 'A',
        whyItWinsAgainstObjectives: 'It pairs the current entrance with confirmed hours on the first screen.',
        whatWasRemoved: ['Intro slideshow before the door photo'],
      },
      viewports: {
        '320': { checked: true, horizontalOverflowPx: 0 },
        '768': { checked: true, horizontalOverflowPx: 0 },
        '390': { checked: true, horizontalOverflowPx: 0 },
        '1440': { checked: true, horizontalOverflowPx: 0 },
      },
      contrast: { minTextRatio: 5.8, minUiRatio: 3.4 },
      typography: { families: ['Fraunces', 'Instrument Sans'] },
      interactiveStates: { hover: true, focus: true, loading: true, empty: true, error: true, retry: true, done: true },
      reducedMotionChecked: true,
      slopFlags: checkedFlags(),
      ...sampleWebProof(t), ...artifacts(t),
    },
    review: {
      ...critique(), reviewer: 'reviewer',
      cold390FirstChecked: true,
      firstThingSeen: 'Blue street entrance and room interior with 8pm hours',
      purposeUnderstood: 'Downtown hi-fi cocktail and vinyl listening lounge',
      nextActionObvious: 'Check opening hours, view drinks, or book a table',
      factsVerifiedAgainstSources: true,
      interactiveControlsVerified: true,
      visualConsistencyChecked: true,
      blindBenchmarkDone: true,
      looksMachineMade: false,
      findings: [{ severity: 'minor', observation: 'No wide seating photo', problem: 'Room size unclear', fix: 'Disclose the gap', resolved: true }],
      promotedPreferences: [],
      verdict: 'pass',
    },
  });
}

test('Evidence library passes full schema, unique-ID, timestamp and privacy validation', () => {
  const res = validateEvidence(EVIDENCE_DIR, { requireVerified: true });
  assert.equal(res.ok, true, `Validation failed:\n${res.errors.join('\n')}`);
  const { totals } = JSON.parse(fs.readFileSync(path.join(EVIDENCE_DIR, 'audit-summary.json'), 'utf8'));
  assert.equal(res.stats.totalVideos, totals.videos);
  assert.equal(res.stats.verifiedVideos, totals.framesInspected);
  assert.equal(res.stats.activeLessons, totals.keptLessons);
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
  assert.equal(inferIndustry('Boutique vinyl listening bar'), 'hospitality');
  assert.equal(inferIndustry('Solo plumber mobile job tracker app'), 'trade');
  assert.equal(inferIndustry('iOS SwiftUI personal budgeting app'), 'mobile-ios');
  assert.equal(inferIndustry('Three.js interactive spatial studio portfolio'), '3d-web');

  const barSel = selectLessons({ brief: 'Boutique vinyl listening bar', stage: 'direction', limit: 12 });
  assert.equal(barSel.count, 12);
  assert.ok(barSel.lessons.every((l) => /^[A-Za-z0-9_-]{11}#\d+$/.test(l.lessonId)));
  assert.ok(new Set(barSel.lessons.map((l) => l.topic)).size >= 4, 'Selection should span at least 4 topics');

  const logoSel = selectLessons({ brief: 'Create a timeless bakery logo and brand identity', stage: 'create', topics: ['logo', 'typography'], limit: 10 });
  assert.equal(logoSel.count, 10);
  assert.ok(logoSel.lessons.some((l) => l.topic === 'logo'));
  assert.ok(logoSel.lessons.some((l) => l.topic === 'typography'));
});

test('Direction gate RED->GREEN: catches stock-photo/missing-Maps failures and passes evidenced place job', t => {
  const good = makePassingPlaceJob(t);
  assert.equal(checkDirection(good).ok, true, JSON.stringify(checkDirection(good).failures));

  const tooFew = structuredClone(good);
  tooFew.direction.competitors.pop();
  assert.equal(checkDirection(tooFew).ok, false);

  // Break 1: stock photos passed off as real storefront proof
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

test('Creation gate RED->GREEN: blocks duplicate skeletons, low contrast, missing states, and owner slop bans', t => {
  const good = makePassingPlaceJob(t);
  assert.equal(checkCreation(good).ok, true, JSON.stringify(checkCreation(good).failures));

  const sameFlow = structuredClone(good);
  sameFlow.creation.roughs[1].sequence = sameFlow.creation.roughs[0].sequence;
  assert.equal(checkCreation(sameFlow).ok, false);

  const missingAxis = structuredClone(good);
  delete missingAxis.creation.roughs[0].commitmentPoint;
  assert.equal(checkCreation(missingAxis).ok, false);

  // Break 1: two rough directions share same skeleton
  const dupSkel = structuredClone(good);
  dupSkel.creation.roughs[1].skeleton = dupSkel.creation.roughs[0].skeleton;
  assert.equal(checkCreation(dupSkel).ok, false);

  // Break 2: contrast 4.37:1 fails (never rounded up!)
  const lowContrast = structuredClone(good);
  lowContrast.creation.contrast.minTextRatio = 4.37;
  assert.equal(checkCreation(lowContrast).ok, false);

  // Break 3: owner slop ban triggered
  const slop = structuredClone(good);
  slop.creation.slopFlags.tracked_caps_eyebrows = true;
  assert.equal(checkCreation(slop).ok, false);
});

test('Review gate RED->GREEN: blocks self-approval, unresolved blockers, and non-owner preference promotion', t => {
  const good = makePassingPlaceJob(t);
  assert.equal(checkReview(good).ok, true, JSON.stringify(checkReview(good).failures));

  // Break 1: Mira approves her own work
  const selfApprove = structuredClone(good);
  selfApprove.review.reviewer = 'mira';
  assert.equal(checkReview(selfApprove).ok, false);

  // Break 2: reviewer tries to promote a taste preference without the owner
  const badPromote = structuredClone(good);
  badPromote.review.promotedPreferences = [{ by: 'reviewer', rule: 'Always use serif' }];
  assert.equal(checkReview(badPromote).ok, false);

  // Break 3: explicit owner promotion -> allowed
  const ownerPromote = structuredClone(good);
  ownerPromote.review.promotedPreferences = [{ by: 'owner', rule: 'Show real entrance and room first' }];
  assert.equal(checkReview(ownerPromote).ok, true);
});

test('Portable Playbook Cards & SKILL.md exist, stay compact, and route cleanly across disciplines', () => {
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'SKILL.md')), 'Missing drop-in SKILL.md');
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'cards/CONTEXT.md')), 'Missing cards/CONTEXT.md');
  const cards = listCards();
  assert.deepEqual(cards.map(c => c.id), ['01','02','03','04','05','06','07','08','09','11','12','13','14','core']);
  assert.equal(routeCards('Master synthesis for design review')[0].id, '09');
  for (const c of cards) {
    assert.ok(c.chars > 200 && c.chars <= 3500, `Card ${c.id} out of compact range: ${c.chars} chars`);
  }

  assert.ok(routeCards('Create a minimal geometric logo and brand identity').some((c) => c.id === '12'));
  assert.ok(routeCards('Build an iOS SwiftUI budgeting app with Dynamic Type').some((c) => c.id === '03'));
  assert.ok(routeCards('Three.js interactive WebGL spatial studio showcase').some((c) => c.id === '01'));
  assert.ok(routeCards('Redesign a boutique vinyl listening bar').some((c) => c.id === '13'));
  assert.ok(routeCards('Outside the box Awwwards creative agency portfolio').some((c) => c.id === '07'));
});

test('Portable brief builder & CLI work end-to-end for any LLM prompt (UI, creativity, mobile, place, tool)', () => {
  const uiBrief = buildPortableBrief({ brief: 'Design an outside-the-box creative SaaS dashboard UI with crisp micro-interactions' });
  assert.equal(uiBrief.routedCards.length, 2);
  assert.ok(uiBrief.lessonIds.length >= 6);
  assert.ok(uiBrief.markdown.includes('# Mira Creative Brief'));
  assert.ok(uiBrief.markdown.includes('check-direction'));
  assert.ok(uiBrief.markdown.length < 18000, `Brief should stay context-lean (got ${uiBrief.markdown.length} chars)`);

  const placeJob = createJobTemplate({ brief: 'Design a local bakery website' });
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

test('R-13 Private job output stays outside Mira and needs force to replace', t => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'mira-init-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const repo = path.join(dir, 'Mira');
  for (const folder of ['_tools', 'cards', '01_evidence']) {
    fs.cpSync(path.join(REPO_ROOT, folder), path.join(repo, folder), { recursive: true });
  }
  const run = (file, ...args) => spawnSync(process.execPath, [
    path.join(repo, '_tools', 'mira.mjs'), 'init-job', 'Design a restaurant website', '--out', file, ...args,
  ], { cwd: dir, encoding: 'utf8' });
  const privateFile = path.join(dir, 'job.json');
  assert.equal(run(privateFile).status, 0);
  fs.writeFileSync(privateFile, 'owner notes');
  const existing = run(privateFile);
  assert.notEqual(existing.status, 0);
  assert.match(existing.stderr, /--force/);
  assert.equal(fs.readFileSync(privateFile, 'utf8'), 'owner notes');
  assert.equal(run(privateFile, '--force').status, 0);
  assert.ok(JSON.parse(fs.readFileSync(privateFile, 'utf8')).direction);
  fs.symlinkSync(repo, path.join(dir, 'alias'), 'junction');
  for (const folder of ['Mira', 'alias']) {
    const file = path.join(folder, 'jobs', 'job.json');
    const blocked = run(file, '--force');
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /outside/i);
    assert.equal(fs.existsSync(path.join(dir, file)), false);
  }
});

test('R-22 Onboarding counts match the cards and documented safeguards', () => {
  const count = listCards().length;
  const method = fs.readFileSync(path.join(REPO_ROOT, '02_direction', 'method.md'), 'utf8');
  const last = Math.max(...Array.from(method.matchAll(/Safeguard (\d+)/g), m => Number(m[1])));
  for (const file of ['README.md', 'SKILL.md']) {
    const text = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
    assert.ok(text.includes(`${count} active`), file);
    assert.ok(text.includes(`The ${last} Safeguards`), file);
    assert.ok(text.includes(`\n${last}. **`), file);
  }
});
