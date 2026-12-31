import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { REPO_ROOT, EVIDENCE_DIR, loadAllEvidence } from './lib/evidence.mjs';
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
import { verifyStatic, writeReceipt } from './lib/verify.mjs';
import { checkedFlags, roughPaths, artifacts, sealReview, critique } from './proof-fixture.mjs';

const CLI = path.join(REPO_ROOT, '_tools', 'mira.mjs');

function validLessonIds(count = 3) {
  const { videos } = loadAllEvidence(EVIDENCE_DIR);
  const out = [];
  for (const v of videos) {
    if (v.basis === 'excluded' || !v.lessons?.length) continue;
    out.push(`${v.id}#1`);
    if (out.length >= count) break;
  }
  return out;
}

function makeWebProof(t) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'mira-dir-proof-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const targetFiles = path.join(dir, 'index.html');
  const receiptPath = path.join(dir, 'proof.json');
  fs.writeFileSync(targetFiles, '<main id="visit"><p id="hours">Opening hours</p><p id="open">Noon</p></main>');
  const reports = {};
  const interactiveChecks = { checked: 0, passed: 0, failed: 0, controls: [] };
  for (const [width, height] of [[320, 256], [390, 844], [768, 1024], [1440, 900]]) {
    reports[width] = {
      width, height, samples: 10, horizontalOverflowPx: 0, errors: [],
      interactiveChecks, wiring: [], minTextRatio: 21, minLargeTextRatio: null, minUiRatio: null,
      focusExpected: 0, focusChecked: 0, minFocusRatio: null,
    };
  }
  writeReceipt({
    ...verifyStatic(targetFiles),
    mode: 'full',
    browser: {
      browserStatus: 'passed',
      url: pathToFileURL(targetFiles).href,
      schemes: { light: reports, dark: reports },
      cssStrip320OverflowPx: 0,
      interactiveChecks,
      selectors: critique().keepSelectors,
      reducedMotionVisible: true,
      findings: [],
    },
  }, receiptPath);
  return { targetFiles, receiptPath };
}

function makeCompleteOverlay() {
  return {
    niche: 'independent vinyl listening bar poster',
    leadersCited: [
      'Leader A (https://leader-a.example.test)',
      'Leader B (https://leader-b.example.test)',
      'Leader C (https://leader-c.example.test)',
    ],
    nicheLaws: [
      'Show date, doors, and neighborhood street at one glance (Leader A).',
      'Anchor the frame in authentic room or record-sleeve imagery (Leader B).',
      'Keep lineup hierarchy scannable from three metres with two sizes max (Leader C).',
    ],
    nicheSlopTells: [
      'Neon synthesizer stock art unrelated to the real room.',
      'Centered stacked lines with identical weight and spacing.',
      'Fake QR placeholder boxes or unverified ticket prices.',
    ],
    mustCarryFacts: ['Verified date and door time', 'Exact venue street address'],
  };
}

function makeValidTally() {
  return {
    probePath: 'C:/tmp/probe/index.html',
    reviewer: 'director-claude',
    modelFamily: 'claude',
    independentContext: true,
    blindFirewallConfirmed: true,
    prescanPassed: true,
    canaryChecked: true,
    canaryPassedDecoy: false,
    aiTells: [
      'Hero top-left micro label reads like a generic template eyebrow.',
      'Bottom event card stacks three equal pills with identical muted tint.',
      'Headline uses decorative em-dash split phrasing instead of direct copy.',
    ],
    items: [
      {
        verdict: 'keep',
        kind: 'fact',
        locus: 'event date and door time',
        evidence: 'Matches owner-confirmed schedule in direction.sources.',
        locksLayout: false,
      },
      {
        verdict: 'fix',
        locus: 'venue address line',
        evidence: 'Low contrast over doorway shadow at mobile thumbnail scale.',
        check: 'Measured contrast reaches >= 4.5:1 on both dark and light crops.',
      },
      {
        verdict: 'kill',
        scope: 'slop_ban',
        locus: 'background texture',
        evidence: 'Generic neon laser stock overlay clashes with the actual wood room.',
        banRule: 'No neon stock overlays or synthetic club light flares.',
      },
    ],
    verdict: 'proceed',
  };
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makeDistinctSkeletons(t) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'mira-dir-skel-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const W = 64;
  const H = 64;
  const paint = (name, fn) => {
    const raw = Buffer.alloc(H * (1 + W * 3));
    for (let y = 0; y < H; y++) {
      const row = y * (1 + W * 3);
      raw[row] = 0;
      for (let x = 0; x < W; x++) {
        const [r, g, b] = fn(x, y);
        raw[row + 1 + x * 3] = r;
        raw[row + 1 + x * 3 + 1] = g;
        raw[row + 1 + x * 3 + 2] = b;
      }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(W, 0);
    ihdr.writeUInt32BE(H, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      pngChunk('IHDR', ihdr),
      pngChunk('IDAT', zlib.deflateSync(raw)),
      pngChunk('IEND', Buffer.alloc(0)),
    ]);
    const file = path.join(dir, `${name}.png`);
    fs.writeFileSync(file, png);
    return file;
  };
  return [
    paint('a', (x, y) => (y < 32 ? [25, 25, 25] : [245, 245, 245])),
    paint('b', (x, y) => (x < 18 ? [25, 25, 25] : (y >= 16 && y < 24 && x >= 24 && x < 56 ? [90, 90, 90] : [245, 245, 245]))),
    paint('c', (x, y) => (
      (x >= 34 && x < 60 && y >= 4 && y < 24) ||
      (x >= 4 && x < 28 && y >= 36 && y < 60) ||
      (x >= 36 && x < 60 && y >= 36 && y < 60)
        ? [35, 35, 35]
        : [245, 245, 245]
    )),
  ];
}

function makeDirectorJob(t, { withCreation = true, withReview = true } = {}) {
  const ids = validLessonIds(3);
  const paths = roughPaths(t);
  const distinctSkels = makeDistinctSkeletons(t);
  const job = createJobTemplate({ brief: 'Redesign website for a neighbourhood vinyl bar' });
  job.industry = 'hospitality';
  job.medium = 'web';
  job.direction = {
    intake: {
      lockedFacts: ['Opens at 8pm Tue-Sun', 'Exact street address verified'],
      lockedAssets: ['Real blue-door exterior photo', 'Existing woodcut bar mark'],
      inspirationalRefs: ['Leader A: direct room photo framing (do not copy palette or name)'],
      blockingGaps: [],
    },
    understanding: {
      whatIsCreated: 'A visit planner for a neighbourhood vinyl bar.',
      audience: 'First-time guests checking the room on a phone.',
      currentProblem: 'Old street photos and mismatched hours confuse arrivals.',
      targetOutcome: 'Picture the entrance and confirm opening time immediately.',
      missingInfo: 'Wide seating photo unavailable — disclosed honestly.',
      successCriteria: 'Cold mobile viewer finds door photo and 8pm opening without scrolling.',
    },
    peopleProblem: 'Visitors cannot recognize the blue entrance door or confirm tonight hours.',
    nextDecision: 'Confirm tonight opening hours, see the real room, and decide to visit.',
    sources: [
      { url: 'https://maps.example.test/venue', observedAt: '2026-12-28', observation: 'Verified map pin and blue entrance door photo.', status: 'verified' },
      { url: 'https://venue.example.test', observedAt: '2026-12-28', observation: 'Owner confirms 8pm opening and Tue-Sun schedule.', status: 'verified' },
    ],
    placeCheck: {
      mapsChecked: true,
      satelliteChecked: true,
      streetViewDate: '2026-11',
      currentTenantConfirmed: true,
      stockUsedAsPlaceProof: false,
      entranceObserved: true,
      interiorObserved: true,
      offeringsAndHoursVerified: true,
    },
    competitors: Array.from({ length: 5 }, (_, i) => ({
      name: `Competitor ${i + 1}`,
      barObserved: 'Authentic room photography and clean schedule',
      gapToBeat: 'Buries entrance cues or tonight hours below fold',
    })),
    modernReferences: {
      scrapedLeaders: [
        { url: 'https://leader-1.example.test', typographyObserved: 'Grotesk display + readable body sans', whyItWorks: 'Door photo and hours appear immediately above fold.', whatNotToCopy: 'Do not copy brand name or copywriting.' },
        { url: 'https://leader-2.example.test', typographyObserved: 'Clean editorial sans + tabular hours', whyItWorks: 'Sticky visit bar makes phone navigation effortless.', whatNotToCopy: 'Do not copy exact grid or colors.' },
      ],
      visualReferences: [
        { source: 'local-design-library', titleOrQuery: 'venue room photography', takeaway: 'Full-bleed room imagery replaces boxed cards.' },
        { source: 'mobbin-mcp', titleOrQuery: 'mobile schedule sheet', takeaway: 'Clear one-thumb tonight status and map jump.' },
      ],
      uiLibraries: [
        { library: 'transitions.dev', stack: 'html', use: 'Lean CSS transitions without React overhead', licenseNote: 'Commercial use permitted' },
      ],
      aestheticEraCheck: 'Contemporary 2026 hospitality site anchored in live leaders and real photography.',
    },
    thesis: 'Step through the blue door straight into tonight vinyl schedule and drink list.',
    swapTestPassed: true,
    paletteOrigin: 'Sampled from blue entrance door, warm brick, and dark wood listening bar.',
    appliedLessons: ids.map((lessonId, i) => ({
      lessonId,
      whyItApplies: `Prevents stale listing confusion for first-time vinyl bar guests (${i + 1}).`,
      choice: `Lead with verified door photo and dated hours (${i + 1}).`,
      rejected: 'Generic dark card template with stock lounge photos',
      test: 'Cold 390px viewer identifies entrance and 8pm opening without scrolling.',
    })),
    discardedLessons: [],
  };
  job.director = {
    id: 'web',
    card: 'directors/web.md',
    proofLane: 'dom',
    overlay: makeCompleteOverlay(),
    probe: { path: 'C:/tmp/probe/index.html', disposable: true, restartsUsed: 0, maxRestarts: 1 },
    tally: makeValidTally(),
  };

  const proof = withCreation ? makeWebProof(t) : null;
  const compA = makeWebProof(t);
  const compB = makeWebProof(t);
  const compC = makeWebProof(t);

  job.finalGate = {
    judge: 'stage6-judge-openai',
    modelFamily: 'openai',
    independentContext: true,
    blindFirewallConfirmed: true,
    canaryChecked: true,
    canaryPassedDecoy: false,
    maxPolishRetries: 2,
    directions: [
      {
        id: 'A',
        archetype: 'atmosphere-story',
        skeletonPath: distinctSkels[0],
        renderPaths: [compA.targetFiles],
        proofPath: compA.receiptPath,
        retainedKeeps: ['event date and door time'],
        thesis: 'Step through the full-bleed blue entrance straight into tonight listening schedule.',
        bestFor: 'First-time guests deciding whether to walk in tonight.',
        biggestRisk: 'Large doorway photograph pushes the cocktail list below the fold.',
        prescanPassed: true,
        polishRetriesUsed: 0,
        status: 'pass',
        droppedReason: '',
      },
      {
        id: 'B',
        archetype: 'direct-utility',
        skeletonPath: distinctSkels[1],
        renderPaths: [compB.targetFiles],
        proofPath: compB.receiptPath,
        retainedKeeps: ['event date and door time'],
        thesis: 'Open immediately to a sidebar schedule and quick tap table-booking bar.',
        bestFor: 'Regulars checking tonight DJ set and open hours in seconds.',
        biggestRisk: 'Narrow sidebar feels cramped on 320px phone widths.',
        prescanPassed: true,
        polishRetriesUsed: 0,
        status: 'pass',
        droppedReason: '',
      },
      {
        id: 'C',
        archetype: 'asymmetric-proof',
        skeletonPath: distinctSkels[2],
        renderPaths: [compC.targetFiles],
        proofPath: compC.receiptPath,
        retainedKeeps: ['event date and door time'],
        thesis: 'Pair room proof cards asymmetrically alongside owner-confirmed prices and hours.',
        bestFor: 'Skeptical planners comparing atmosphere and drink prices before traveling.',
        biggestRisk: 'Staggered cards delay the single clearest entrance cue.',
        prescanPassed: true,
        polishRetriesUsed: 0,
        status: 'pass',
        droppedReason: '',
      },
    ],
    selection: {
      by: 'owner',
      mode: 'pick',
      selectedIds: ['A'],
      blendNotes: '',
      userWords: 'Pick A for the real doorway first.',
    },
    verdict: 'selected',
  };

  if (withCreation) {
    Object.assign(job.creation, {
      author: 'mira',
      authorModelFamily: 'gemini',
      isNewBrand: false,
      roughs: [
        {
          name: 'A', skeleton: 'full-bleed-door-first', greySkeletonChecked: true, skeletonPath: paths[0],
          sequence: 'door then hours', unitOfInteraction: 'guided tour', divisionOfLabour: 'venue orders',
          entryPoint: 'entrance', commitmentPoint: 'visit', weakness: 'Long photo pushes menu lower.',
        },
        {
          name: 'B', skeleton: 'asymmetric-menu-split', greySkeletonChecked: true, skeletonPath: paths[1],
          sequence: 'drinks then room', unitOfInteraction: 'split browse', divisionOfLabour: 'guest compares',
          entryPoint: 'menu', commitmentPoint: 'order', weakness: 'Tight split on narrow phones.',
        },
        {
          name: 'C', skeleton: 'modular-schedule-grid', greySkeletonChecked: true, skeletonPath: paths[2],
          sequence: 'tonight then map', unitOfInteraction: 'schedule list', divisionOfLabour: 'guest filters',
          entryPoint: 'schedule', commitmentPoint: 'save night', weakness: 'Delays entrance photo.',
        },
      ],
      directionChallenge: {
        chosenRough: 'A',
        whyItWinsAgainstObjectives: 'Door photo and confirmed 8pm opening solve arrival confusion immediately.',
        whatWasRemoved: ['Auto-playing intro carousel'],
      },
      viewports: {
        '320': { checked: true, horizontalOverflowPx: 0 },
        '768': { checked: true, horizontalOverflowPx: 0 },
        '390': { checked: true, horizontalOverflowPx: 0 },
        '1440': { checked: true, horizontalOverflowPx: 0 },
      },
      contrast: { minTextRatio: 5.4, minUiRatio: 3.3 },
      typography: { families: ['Bricolage Grotesque', 'Plus Jakarta Sans'] },
      interactiveStates: { hover: true, focus: true, loading: true, empty: true, error: true, retry: true, done: true },
      reducedMotionChecked: true,
      slopFlags: checkedFlags(),
      ...proof,
      ...artifacts(t),
    });
  } else {
    job.creation.author = 'mira';
    job.creation.authorModelFamily = 'gemini';
  }

  if (withReview) {
    Object.assign(job.review, {
      ...critique(),
      reviewer: 'fresh-reviewer-gpt',
      cold390FirstChecked: true,
      firstThingSeen: 'Blue doorway photo with 8pm opening hours',
      purposeUnderstood: 'Neighbourhood vinyl listening bar',
      nextActionObvious: 'Check tonight schedule or directions',
      factsVerifiedAgainstSources: true,
      interactiveControlsVerified: true,
      visualConsistencyChecked: true,
      blindBenchmarkDone: true,
      looksMachineMade: false,
      verdict: 'pass',
    });
    sealReview(job);
  }
  return job;
}

test('All 7 medium directors, CONTEXT.md, and _overlay.md exist and stay lean', () => {
  assert.ok(fs.existsSync(path.join(DIRECTORS_DIR, 'CONTEXT.md')));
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
    assert.match(loaded.content, /## Tally Rules/);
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
  const good = makeDirectorJob(t, { withCreation: false, withReview: false });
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
  const good = makeDirectorJob(t, { withCreation: false, withReview: false });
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
  const job = makeDirectorJob(t, { withCreation: true, withReview: true });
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
  const job = makeDirectorJob(t, { withCreation: true, withReview: true });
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

test('CLI director, director-packet, check-tally, next and brief integration work cleanly', (t) => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'mira-director-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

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
  const job = makeDirectorJob(t, { withCreation: true, withReview: true });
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
