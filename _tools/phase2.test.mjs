import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, loadAllEvidence, EVIDENCE_DIR } from './lib/evidence.mjs';
import {
  decodePng,
  downsample32x32,
  wireframeOverlap,
  compareSkeletons,
  checkDivergence,
} from './lib/divergence.mjs';
import {
  inspectRasterImage,
  verifyPrint,
  writePrintReceipt,
  verifyPrintReceipt,
} from './lib/print-verify.mjs';
import { buildFinalGatePacket, checkFinalGate } from './lib/final-gate.mjs';
import { computeNextStep } from './lib/director.mjs';
import { checkCreation, checkReview } from './lib/gates.mjs';
import { verifyStatic, writeReceipt } from './lib/verify.mjs';
import { buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { checkedFlags, roughPaths, artifacts, sealReview, critique } from './proof-fixture.mjs';

const CLI = path.join(REPO_ROOT, '_tools', 'mira.mjs');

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

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function encodePng({ width, height, colorType = 2, filterType = 0, interlace = 0, pixelFn, palette = null, trns = null }) {
  const chMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const bpp = chMap[colorType];
  const stride = width * bpp;
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const vals = pixelFn(x, y);
      for (let c = 0; c < bpp; c++) {
        raw[y * stride + x * bpp + c] = vals[c] & 0xff;
      }
    }
  }
  const filtered = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const fRow = y * (1 + stride);
    const rRow = y * stride;
    const pRow = rRow - stride;
    filtered[fRow] = filterType;
    for (let x = 0; x < stride; x++) {
      const v = raw[rRow + x];
      const left = x >= bpp ? raw[rRow + x - bpp] : 0;
      const up = y > 0 ? raw[pRow + x] : 0;
      const upLeft = y > 0 && x >= bpp ? raw[pRow + x - bpp] : 0;
      let out;
      if (filterType === 0) out = v;
      else if (filterType === 1) out = (v - left) & 0xff;
      else if (filterType === 2) out = (v - up) & 0xff;
      else if (filterType === 3) out = (v - ((left + up) >> 1)) & 0xff;
      else out = (v - paeth(left, up, upLeft)) & 0xff;
      filtered[fRow + 1 + x] = out;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  ihdr[12] = interlace;
  const chunks = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
  ];
  if (palette) chunks.push(pngChunk('PLTE', Buffer.from(palette)));
  if (trns) chunks.push(pngChunk('tRNS', Buffer.from(trns)));
  chunks.push(pngChunk('IDAT', zlib.deflateSync(filtered)));
  chunks.push(pngChunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

function makeMinimalJpeg(width, height) {
  return Buffer.from([
    0xff, 0xd8, // SOI
    0xff, 0xdb, 0x00, 0x84, 0x00, ...new Array(64).fill(0x10), 0x01, ...new Array(64).fill(0x10), // DQT tables 0 & 1
    0xff, 0xc0, 0x00, 0x11, 0x08, // SOF0, len 17, 8-bit
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xda, 0x00, 0x0c, 0x03, 0x01, 0x00, 0x02, 0x11, 0x03, 0x11, 0x00, 0x3f, 0x00, // SOS header
    0x42, 0x80, // entropy-coded scan payload bytes
    0xff, 0xd9, // EOI
  ]);
}

function makeMinimalWebpVp8x(width, height) {
  const buf = Buffer.alloc(44);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36, 4); // total 44 - 8
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  const w = width - 1;
  const h = height - 1;
  buf[24] = w & 0xff;
  buf[25] = (w >> 8) & 0xff;
  buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff;
  buf[28] = (h >> 8) & 0xff;
  buf[29] = (h >> 16) & 0xff;
  // Valid minimal VP8L payload chunk (signature 0x2f + 5 bytes, padded to even 6)
  buf.write('VP8L', 30, 'ascii');
  buf.writeUInt32LE(5, 34);
  buf[38] = 0x2f;
  buf[39] = w & 0xff;
  buf[40] = ((h & 0x03) << 6) | ((w >> 8) & 0x3f);
  buf[41] = (h >> 2) & 0xff;
  buf[42] = (h >> 10) & 0x0f;
  buf[43] = 0x00;
  return buf;
}

function writeArchetypePngs(dir) {
  const W = 96;
  const H = 96;
  const save = (name, pixelFn, w = W, h = H) => {
    const p = path.join(dir, name);
    fs.writeFileSync(p, encodePng({ width: w, height: h, colorType: 2, pixelFn }));
    return p;
  };
  const fullBleed = save('arch-a.png', (x, y) => (y < 50 ? [20, 20, 20] : [245, 245, 245]));
  const typographic = save('arch-b.png', (x, y) => (
    x < 26 ? [22, 22, 22] : (y >= 20 && y < 32 && x >= 34 && x < 84 ? [95, 95, 95] : [246, 246, 246])
  ));
  const modular = save('arch-c.png', (x, y) => (
    (x >= 50 && x < 90 && y >= 6 && y < 36) ||
    (x >= 6 && x < 44 && y >= 54 && y < 90) ||
    (x >= 52 && x < 90 && y >= 54 && y < 90)
      ? [30, 30, 30]
      : [246, 246, 246]
  ));
  const inverted = save('arch-a-inv.png', (x, y) => (y < 50 ? [240, 240, 240] : [18, 18, 18]));
  const colorSwap = save('arch-a-swap.png', (x, y) => (
    y < 50 ? [12, 95, 190] : [235, 180, 40]
  ));
  const nonLinearSwap = save('arch-3band-1.png', (x, y) => (
    y < 32 ? [15, 15, 15] : (y < 64 ? [120, 120, 120] : [245, 245, 245])
  ));
  const nonLinearSwap2 = save('arch-3band-2.png', (x, y) => (
    y < 32 ? [240, 40, 40] : (y < 64 ? [250, 250, 250] : [20, 200, 180])
  ));
  const shifted = save('arch-a-shift.png', (x, y) => (y < 52 ? [20, 20, 20] : [245, 245, 245]));

  // Realistic multi-box mobile wireframes for shift & blank-tail tests (M1)
  const boxes = [[24, 24, 120, 24], [24, 110, 340, 48], [24, 172, 260, 48], [24, 260, 342, 260], [24, 560, 160, 52], [24, 650, 342, 16], [24, 680, 300, 16]];
  const wf = (dx = 0, dy = 0) => (x, y) => (
    boxes.some(([bx, by, bw, bh]) => x >= bx + dx && x < bx + dx + bw && y >= by + dy && y < by + dy + bh)
      ? [60, 60, 60]
      : [255, 255, 255]
  );
  const wfBase = save('wf-base.png', wf(0, 0), 390, 844);
  const wfShift28 = save('wf-shift28.png', wf(0, 28), 390, 844);
  const wfTail = save('wf-tail.png', wf(0, 0), 390, 1100);
  const wfBlank = save('wf-blank.png', () => [255, 255, 255], 390, 844);
  const wfTiny = save('wf-tiny.png', () => [0, 0, 0], 1, 1);

  return {
    fullBleed, typographic, modular, inverted, colorSwap, nonLinearSwap, nonLinearSwap2, shifted,
    wfBase, wfShift28, wfTail, wfBlank, wfTiny,
  };
}

function makeTempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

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

function makeDomReceiptForFile(dir, name) {
  const targetFiles = path.join(dir, name);
  const receiptPath = path.join(dir, `${name}.receipt.json`);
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

function makePhase2Job(t, dir, skels) {
  const ids = validLessonIds(3);
  const paths = roughPaths(t);
  const site = makeDomReceiptForFile(dir, 'site.html');
  const compA = makeDomReceiptForFile(dir, 'comp-a.html');
  const compB = makeDomReceiptForFile(dir, 'comp-b.html');
  const compC = makeDomReceiptForFile(dir, 'comp-c.html');

  const job = createJobTemplate({ brief: 'Redesign website for a neighbourhood vinyl bar' });
  job.industry = 'hospitality';
  job.medium = 'web';
  job.direction = {
    intake: {
      lockedFacts: ['Opens at 8pm Tue-Sun'],
      lockedAssets: ['Blue-door entrance photo'],
      inspirationalRefs: ['Leader A: framing only'],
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
      mapsChecked: true, satelliteChecked: true, streetViewDate: '2026-11',
      currentTenantConfirmed: true, stockUsedAsPlaceProof: false,
      entranceObserved: true, interiorObserved: true, offeringsAndHoursVerified: true,
    },
    competitors: Array.from({ length: 5 }, (_, i) => ({
      name: `Competitor ${i + 1}`,
      barObserved: 'Authentic room photography',
      gapToBeat: 'Buries entrance cues below fold',
    })),
    modernReferences: {
      scrapedLeaders: [
        { url: 'https://leader-1.example.test', typographyObserved: 'Grotesk display + readable sans', whyItWorks: 'Door photo and hours appear above fold.', whatNotToCopy: 'Do not copy brand name.' },
        { url: 'https://leader-2.example.test', typographyObserved: 'Clean editorial sans', whyItWorks: 'Sticky visit bar aids phone navigation.', whatNotToCopy: 'Do not copy grid.' },
      ],
      visualReferences: [
        { source: 'local-design-library', titleOrQuery: 'venue room photo', takeaway: 'Full-bleed room imagery replaces boxed cards.' },
        { source: 'mobbin-mcp', titleOrQuery: 'schedule sheet', takeaway: 'Clear one-thumb tonight status.' },
      ],
      uiLibraries: [{ library: 'transitions.dev', stack: 'html', use: 'Lean CSS motion', licenseNote: 'Commercial OK' }],
      aestheticEraCheck: 'Contemporary 2026 hospitality site anchored in live leaders.',
    },
    thesis: 'Step through the blue door straight into tonight vinyl schedule.',
    swapTestPassed: true,
    paletteOrigin: 'Sampled from blue entrance door and warm brick.',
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
    overlay: {
      niche: 'vinyl listening bar',
      leadersCited: ['https://leader-1.example.test', 'https://leader-2.example.test', 'https://leader-3.example.test'],
      nicheLaws: [
        'Show date, doors, and neighborhood street at one glance.',
        'Anchor the frame in authentic room or record-sleeve imagery.',
        'Keep lineup hierarchy scannable from three metres with two sizes.',
      ],
      nicheSlopTells: [
        'Neon synthesizer stock art unrelated to the real room.',
        'Centered stacked lines with identical weight and spacing.',
        'Fake QR placeholder boxes or unverified ticket prices.',
      ],
      mustCarryFacts: ['Doors 8pm', '241 Main St'],
    },
    probe: { path: 'C:/tmp/probe/index.html', disposable: true, restartsUsed: 0, maxRestarts: 1 },
    tally: {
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
        { verdict: 'keep', id: 'keep-hours', kind: 'fact', locus: 'doors 8pm schedule', evidence: 'Matches owner-confirmed schedule in direction.sources.', locksLayout: false },
        { verdict: 'fix', locus: 'venue address line', evidence: 'Low contrast over doorway shadow.', check: 'Measured contrast reaches >= 4.5:1.' },
        { verdict: 'kill', scope: 'slop_ban', locus: 'background texture', evidence: 'Neon laser stock overlay clashes with wood room.', banRule: 'No neon stock overlays.' },
      ],
      verdict: 'proceed',
    },
  };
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
        skeletonPath: skels.fullBleed,
        renderPaths: [compA.targetFiles],
        proofPath: compA.receiptPath,
        retainedKeeps: ['keep-hours'],
        thesis: 'Full-bleed entrance photo leads directly into tonight vinyl schedule.',
        bestFor: 'First-time guests deciding whether to walk in tonight.',
        biggestRisk: 'Large hero image pushes drink pricing below the mobile fold.',
        prescanPassed: true,
        polishRetriesUsed: 0,
        status: 'pass',
        droppedReason: '',
      },
      {
        id: 'B',
        archetype: 'direct-utility',
        skeletonPath: skels.typographic,
        renderPaths: [compB.targetFiles],
        proofPath: compB.receiptPath,
        retainedKeeps: ['doors 8pm schedule'],
        thesis: 'Sidebar schedule puts tonight DJ times and directions at the top.',
        bestFor: 'Regulars checking set times quickly from a phone.',
        biggestRisk: 'Sidebar rail gets tight at 320px narrow reflow.',
        prescanPassed: true,
        polishRetriesUsed: 0,
        status: 'pass',
        droppedReason: '',
      },
      {
        id: 'C',
        archetype: 'asymmetric-proof',
        skeletonPath: skels.modular,
        renderPaths: [compC.targetFiles],
        proofPath: compC.receiptPath,
        retainedKeeps: ['keep-hours'],
        thesis: 'Modular proof cards pair room photos beside verified prices.',
        bestFor: 'Skeptical planners comparing atmosphere and drink prices.',
        biggestRisk: 'Card grid slows the single fastest entrance recognition cue.',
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
      whyItWinsAgainstObjectives: 'Door photo and confirmed 8pm opening solve arrival confusion.',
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
    targetFiles: site.targetFiles,
    receiptPath: site.receiptPath,
    ...artifacts(t),
  });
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
  return { job, receiptPath: site.receiptPath, targetFiles: site.targetFiles, compA, compB, compC };
}

test('decodePng handles color types 0, 2, 3, 4, 6 and PNG filters 0..4 accurately', () => {
  const W = 12;
  const H = 8;
  const palette = [10, 20, 30, 220, 230, 240];
  const trns = [128, 255];
  const cases = [
    { colorType: 0, pixelFn: (x, y) => [x * 20 + y * 5] },
    { colorType: 2, pixelFn: (x, y) => [x * 15, y * 25, (x + y) * 10] },
    { colorType: 3, palette, trns, pixelFn: (x, y) => [(x + y) % 2] },
    { colorType: 4, pixelFn: (x, y) => [x * 18, 200] },
    { colorType: 6, pixelFn: (x, y) => [x * 15, y * 20, 120, 128] },
  ];
  for (const cfg of cases) {
    for (let filterType = 0; filterType <= 4; filterType++) {
      const buf = encodePng({ width: W, height: H, ...cfg, filterType });
      const dec = decodePng(buf);
      assert.equal(dec.width, W);
      assert.equal(dec.height, H);
      assert.equal(dec.luminance.length, W * H);
      const grid = downsample32x32(dec);
      assert.equal(grid.length, 1024);
      assert.ok(grid.every((v) => Number.isFinite(v) && v >= 0 && v <= 255));
    }
  }
  assert.throws(() => decodePng(Buffer.from('not a png')), /signature/i);
});

test('compareSkeletons rejects inversions, paint-swaps, shifts, blank tails, blank pages, and 1x1 pixels', (t) => {
  const dir = makeTempDir(t, 'mira-div-');
  const skels = writeArchetypePngs(dir);

  const distinct = compareSkeletons([skels.fullBleed, skels.typographic, skels.modular]);
  assert.equal(distinct.ok, true, JSON.stringify(distinct));
  assert.ok(distinct.pairs.every((p) => p.overlap <= 0.70), JSON.stringify(distinct.pairs));

  for (const [label, a, b] of [
    ['theme inversion', skels.fullBleed, skels.inverted],
    ['color swap', skels.fullBleed, skels.colorSwap],
    ['non-linear 3-band paint swap', skels.nonLinearSwap, skels.nonLinearSwap2],
    ['minor shift', skels.fullBleed, skels.shifted],
    ['28px vertical shift', skels.wfBase, skels.wfShift28],
    ['blank tail 844->1100', skels.wfBase, skels.wfTail],
    ['blank white page', skels.wfBase, skels.wfBlank],
    ['1x1 pixel', skels.wfBase, skels.wfTiny],
    ['identical bytes', skels.fullBleed, skels.fullBleed],
  ]) {
    const res = compareSkeletons([a, b]);
    assert.equal(res.ok, false, `Expected failure for ${label}: ${JSON.stringify(res)}`);
  }

  assert.equal(compareSkeletons([skels.fullBleed, skels.modular], { maxOverlap: 0 }).ok, false);
  assert.equal(compareSkeletons([skels.fullBleed, skels.modular], { maxOverlap: 1.5 }).ok, false);
  assert.equal(wireframeOverlap(new Float64Array(1024), new Float64Array(1024)).overlap, 1);
});

test('checkDivergence enforces archetypes, boilerplate filters, exact KEEP, non-Latin KEEP, and roughs fallback', (t) => {
  const dir = makeTempDir(t, 'mira-div-job-');
  const skels = writeArchetypePngs(dir);
  const { job } = makePhase2Job(t, dir, skels);

  assert.equal(checkDivergence(job).ok, true, JSON.stringify(checkDivergence(job).failures));

  // H7: init-job heavy template with valid creation.roughs must NOT be shadowed by blank finalGate.directions
  const tpl = createJobTemplate({ brief: 'Website for a Windsor bakery' });
  tpl.creation.roughs = job.finalGate.directions.map((d) => ({
    archetype: d.archetype,
    skeletonPath: d.skeletonPath,
    thesis: d.thesis,
    bestFor: d.bestFor,
    biggestRisk: d.biggestRisk,
  }));
  assert.equal(checkDivergence(tpl).ok, true, JSON.stringify(checkDivergence(tpl).failures));

  const mutations = [
    ['duplicate archetype', (j) => { j.finalGate.directions[1].archetype = j.finalGate.directions[0].archetype; }, /Duplicate archetype/],
    ['generic archetype Option B', (j) => { j.finalGate.directions[1].archetype = 'Option B'; }, /non-generic archetype/],
    ['generic archetype Default layout', (j) => { j.finalGate.directions[1].archetype = 'Default layout'; }, /non-generic archetype/],
    ['generic archetype Dark mode', (j) => { j.finalGate.directions[1].archetype = 'Dark mode'; }, /non-generic archetype/],
    ['generic archetype Option A1', (j) => { j.finalGate.directions[1].archetype = 'Option A1'; }, /non-generic archetype/],
    ['generic archetype Color swap v2', (j) => { j.finalGate.directions[1].archetype = 'Color swap v2'; }, /non-generic archetype/],
    ['generic archetype Layout one', (j) => { j.finalGate.directions[1].archetype = 'Layout one'; }, /non-generic archetype/],
    ['generic archetype punctuation', (j) => { j.finalGate.directions[1].archetype = '!!!!'; }, /non-generic archetype/],
    ['boilerplate biggestRisk 1', (j) => { j.finalGate.directions[0].biggestRisk = 'No significant risks'; }, /biggestRisk/],
    ['boilerplate biggestRisk 2', (j) => { j.finalGate.directions[0].biggestRisk = 'Nothing whatsoever'; }, /biggestRisk/],
    ['boilerplate biggestRisk 3', (j) => { j.finalGate.directions[0].biggestRisk = 'There are no real concerns'; }, /biggestRisk/],
    ['boilerplate biggestRisk 4', (j) => { j.finalGate.directions[0].biggestRisk = 'No downside whatsoever'; }, /biggestRisk/],
    ['boilerplate biggestRisk 5', (j) => { j.finalGate.directions[0].biggestRisk = 'Not applicable here'; }, /biggestRisk/],
    ['duplicate thesis', (j) => { j.finalGate.directions[2].thesis = j.finalGate.directions[0].thesis; }, /Duplicate thesis/],
    ['duplicate bestFor', (j) => { j.finalGate.directions[2].bestFor = j.finalGate.directions[0].bestFor; }, /Duplicate bestFor/],
    ['missing KEEP retention', (j) => { j.finalGate.directions[1].retainedKeeps = []; }, /KEEP item/],
    ['prefix KEEP bypass k1 vs k10', (j) => {
      j.director.tally.items.push({ verdict: 'keep', id: 'k1', kind: 'fact', locus: 'hero price', evidence: 'Checked owner menu.' });
      j.director.tally.items.push({ verdict: 'keep', id: 'k10', kind: 'fact', locus: 'footer map', evidence: 'Checked Google Maps.' });
      for (const d of j.finalGate.directions) d.retainedKeeps = ['keep-hours', 'k10'];
    }, /KEEP item "k1"/],
    ['substring negated KEEP bypass', (j) => {
      j.director.tally.items = [{ verdict: 'keep', id: 'k1', kind: 'fact', locus: 'hero price', evidence: 'Checked owner menu.' }];
      j.finalGate.directions[0].retainedKeeps = ['removed the hero price'];
    }, /KEEP item "k1"/],
    ['color-swapped clone', (j) => { j.finalGate.directions[1].skeletonPath = skels.colorSwap; }, /Wireframe overlap/],
    ['relative skeletonPath', (j) => { j.finalGate.directions[0].skeletonPath = 'arch-a.png'; }, /absolute PNG/],
  ];
  for (const [label, mutate, pattern] of mutations) {
    const copy = structuredClone(job);
    mutate(copy);
    const res = checkDivergence(copy);
    assert.equal(res.ok, false, `Expected failure for ${label}`);
    assert.match(res.failures.join('\n'), pattern, label);
  }

  // L1: non-Latin KEEP locus copied verbatim passes exact Unicode matching
  const nonLatin = structuredClone(job);
  nonLatin.director.tally.items = [{ verdict: 'keep', kind: 'fact', locus: '价格标签', evidence: 'Confirmed against owner menu.' }];
  for (const d of nonLatin.finalGate.directions) d.retainedKeeps = ['价格标签'];
  assert.equal(checkDivergence(nonLatin).ok, true, JSON.stringify(checkDivergence(nonLatin).failures));
});

test('verifyPrint checks HTML flyers, visibility/occlusion, SVG contrast, bleed circles, linked CSS receipts, and strict raster integrity', async (t) => {
  const dir = makeTempDir(t, 'mira-print-');
  const outsideReceipt = path.join(dir, 'print-receipt.json');

  const cleanHtml = path.join(dir, 'clean.html');
  fs.writeFileSync(cleanHtml, `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; padding: 0; width: 1080px; height: 1350px; overflow: hidden; background: #14212b; color: #f6f4ef; font-family: system-ui, sans-serif; }
    .bg { position: absolute; inset: 0; width: 1080px; height: 1350px; background: #14212b; }
    .frame { position: relative; padding: 72px; box-sizing: border-box; height: 1350px; display: flex; flex-direction: column; justify-content: space-between; }
    h1 { margin: 0; font-size: 96px; line-height: 1.02; }
    p { margin: 0; font-size: 36px; line-height: 1.35; }
  </style></head><body>
    <div class="bg" data-background></div>
    <main class="frame">
      <h1>Late Vinyl Night</h1>
      <div><p>Doors 8pm</p><p>241 Main St</p></div>
    </main>
  </body></html>`);

  const jobFile = path.join(dir, 'job.json');
  const skels = writeArchetypePngs(dir);
  const { job } = makePhase2Job(t, dir, skels);
  fs.writeFileSync(jobFile, JSON.stringify(job));

  const cleanRes = await verifyPrint(cleanHtml, { width: 1080, height: 1350, safeMargin: 48, jobPath: jobFile });
  assert.equal(cleanRes.ok, true, JSON.stringify(cleanRes.findings));
  assert.equal(cleanRes.mode, 'html-print');
  writePrintReceipt(cleanRes, outsideReceipt);
  assert.equal(verifyPrintReceipt(outsideReceipt, cleanHtml).ok, true);

  // Tampering post-receipt breaks verification
  fs.appendFileSync(cleanHtml, '\n<!-- changed -->\n');
  assert.equal(verifyPrintReceipt(outsideReceipt, cleanHtml).ok, false);

  // M6: linked CSS on single-file poster.html is hashed and tampering breaks receipt
  const linkedDir = path.join(dir, 'linked');
  fs.mkdirSync(linkedDir);
  const cssFile = path.join(linkedDir, 'style.css');
  const posterFile = path.join(linkedDir, 'poster.html');
  fs.writeFileSync(cssFile, 'body { color: #111; }');
  fs.writeFileSync(posterFile, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="style.css"></head><body style="margin:0;width:1080px;height:1350px;background:#fff;padding:72px;box-sizing:border-box;font-family:Arial"><h1 style="font-size:90px;margin:0">Night Market</h1><p style="font-size:32px;margin:0">Sat 14 Feb</p></body></html>`);
  const linkedRes = await verifyPrint(posterFile);
  assert.equal(linkedRes.ok, true, JSON.stringify(linkedRes.findings));
  assert.ok(linkedRes.files.some((f) => f.path === 'style.css'), JSON.stringify(linkedRes.files));
  const linkedRc = path.join(dir, 'linked-receipt.json');
  writePrintReceipt(linkedRes, linkedRc);
  assert.equal(verifyPrintReceipt(linkedRc).ok, true);
  fs.writeFileSync(cssFile, 'h1,p { color: #fff !important; font-size: 6px !important; }');
  assert.equal(verifyPrintReceipt(linkedRc).ok, false);

  // M4: decorative data-bleed circle in overflow:hidden poster must NOT trigger clipped_text
  const bleedHtml = path.join(dir, 'bleed.html');
  fs.writeFileSync(bleedHtml, `<!doctype html><html><body style="margin:0;width:1080px;height:1350px;overflow:hidden;background:#fff;color:#111;font-family:Arial"><div style="position:relative;width:1080px;height:1350px;overflow:hidden"><div style="position:absolute;left:80px;top:80px"><h1 style="font-size:90px;margin:0">Friday Market</h1><p style="font-size:32px;margin:0">Food and music</p></div><div data-bleed style="position:absolute;right:-200px;bottom:-200px;width:600px;height:600px;border-radius:50%;background:#fc0"></div></div></body></html>`);
  const bleedRes = await verifyPrint(bleedHtml);
  assert.equal(bleedRes.ok, true, JSON.stringify(bleedRes.findings));

  // Safe margin violation + overflow + low contrast + tiny thumbnail text + broken image + missing fact
  const badHtml = path.join(dir, 'bad.html');
  fs.writeFileSync(badHtml, `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; padding: 0; width: 1080px; height: 1350px; background: #ffffff; color: #dcdcdc; font-family: system-ui, sans-serif; }
    .edge { position: absolute; left: 4px; top: 4px; font-size: 48px; white-space: nowrap; }
    .tiny { position: absolute; left: 80px; top: 200px; font-size: 12px; color: #111111; }
    .clip { position: absolute; left: 80px; top: 300px; width: 80px; height: 30px; overflow: hidden; color: #111111; font-size: 28px; white-space: nowrap; }
    .wide { position: absolute; left: 1000px; top: 500px; width: 200px; height: 40px; }
  </style></head><body>
    <h1 class="edge">Clipped Pale Title</h1>
    <p class="tiny">Tiny fine print that vanishes in feed</p>
    <div class="clip">Overflowing line inside small box</div>
    <img class="wide" src="missing-photo.png" alt="Broken flyer photo">
  </body></html>`);

  const badRes = await verifyPrint(badHtml, {
    width: 1080,
    height: 1350,
    safeMargin: 48,
    requireText: ['Doors 8pm'],
  });
  assert.equal(badRes.ok, false);
  const rules = new Set(badRes.findings.map((f) => f.rule));
  assert.ok(rules.has('safe_margin_violation'), [...rules].join(','));
  assert.ok(rules.has('canvas_horizontal_overflow'), [...rules].join(','));
  assert.ok(rules.has('wcag_contrast_failure'), [...rules].join(','));
  assert.ok(rules.has('thumbnail_text_unreadable'), [...rules].join(','));
  assert.ok(rules.has('clipped_text'), [...rules].join(','));
  assert.ok(rules.has('broken_image'), [...rules].join(','));
  assert.ok(rules.has('missing_required_text'), [...rules].join(','));

  // H3, H4, H5 HTML regressions
  const basePage = (body, css = '') => `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:1080px;height:1350px;overflow:hidden;background:#fff;color:#111;font-family:Arial}h1{font-size:90px;margin:0}p{font-size:32px;margin:0}.s{position:absolute;left:80px;top:80px}${css}</style><body>${body}</body>`;
  const head = '<div class="s"><h1>Friday Market</h1><p>Food and music</p></div>';
  const htmlChecks = [
    ['empty white page', basePage(''), {}, 'empty_poster'],
    ['fact in opacity:0', basePage(head + '<p class="s" style="top:600px;opacity:0">Sat 14 Feb 9PM</p>'), { requireText: ['Sat 14 Feb 9PM'] }, 'missing_required_text'],
    ['fact occluded by opaque box', basePage(head + '<p style="position:absolute;left:80px;top:600px">Sat 14 Feb 9PM</p><div style="position:absolute;left:0;top:560px;width:1080px;height:200px;background:#fff"></div>'), { requireText: ['Sat 14 Feb 9PM'] }, 'missing_required_text'],
    ['fact occluded by pointer-events none overlay', basePage(head + '<p style="position:absolute;left:80px;top:600px">Dec 31</p><div style="position:fixed;inset:0;background:#fff;pointer-events:none"></div>'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['fact occluded by body::after overlay', basePage(head + '<p style="position:absolute;left:80px;top:600px">Dec 31</p>', 'body::after{content:"";position:fixed;inset:0;background:#fff}'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['fact in filter:opacity(0)', basePage(head + '<p class="s" style="top:600px;filter:opacity(0)">Dec 31</p>'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['fact in clip-path:inset(100%)', basePage(head + '<p class="s" style="top:600px;clip-path:inset(100%)">Dec 31</p>'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['SVG fill-opacity 0 hides required fact', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="120"><text x="0" y="80" font-size="60" fill-opacity="0">Dec 31</text></svg>'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['SVG white rect over text hides required fact', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="120"><text x="0" y="80" font-size="60">Dec 31</text><rect width="900" height="120" fill="#fff"/></svg>'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['SVG white gradient text fails contrast', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="120"><defs><linearGradient id="g"><stop stop-color="#fff"/></linearGradient></defs><text x="0" y="80" font-size="60" fill="url(#g)">Dec 31</text></svg>'), { requireText: ['Dec 31'] }, 'wcag_contrast_failure'],
    ['fact fading in after 30s delay', basePage(head + '<p class="s" style="top:600px;animation:f 1s 30s both">Sat 14 Feb 9PM</p>', '@keyframes f{from{opacity:0}to{opacity:1}}'), { requireText: ['Sat 14 Feb 9PM'] }, 'missing_required_text'],
    ['required $10 vs poster $100', basePage(head + '<p class="s" style="top:600px">Tickets $100</p>'), { requireText: ['$10'] }, 'missing_required_text'],
    ['required $10 vs poster $10,000', basePage(head + '<p class="s" style="top:600px">VIP tables $10,000</p>'), { requireText: ['$10'] }, 'missing_required_text'],
    ['required $10 vs poster $10.99', basePage(head + '<p class="s" style="top:600px">Entry $10.99</p>'), { requireText: ['$10'] }, 'missing_required_text'],
    ['required Doors 8 vs poster Doors 8:30', basePage(head + '<p class="s" style="top:600px">Doors 8:30</p>'), { requireText: ['Doors 8'] }, 'missing_required_text'],
    ['aria-hidden wrapper cannot hide 8px corner text', basePage('<main aria-hidden="true">' + head + '<div style="position:absolute;left:0;top:0;font-size:8px">tiny edge text</div></main>'), {}, 'safe_margin_violation'],
    ['data-background on body cannot hide 8px corner text', basePage(head + '<div style="position:absolute;left:0;top:0;font-size:8px">tiny edge text</div>').replace('<body>', '<body data-background>'), {}, 'thumbnail_text_unreadable'],
    ['transform scale(.1) renders 10px', basePage(head + '<p style="position:absolute;left:80px;top:600px;font-size:100px;transform:scale(.1);transform-origin:0 0">Tickets at the door</p>'), {}, 'thumbnail_text_unreadable'],
    ['css scale property renders 4.4px', basePage(head + '<p style="position:absolute;left:80px;top:600px;font-size:44px;scale:.1;transform-origin:0 0">Tickets at the door</p>'), {}, 'thumbnail_text_unreadable'],
    ['css zoom property renders 4.4px', basePage(head + '<p style="position:absolute;left:80px;top:600px;font-size:44px;zoom:.1">Tickets at the door</p>'), {}, 'thumbnail_text_unreadable'],
    ['transition svg white fails contrast', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="300"><text x="0" y="80" font-size="60" fill="#fff">Dec 31</text></svg>', 'svg text{transition:all 5s}'), {}, 'wcag_contrast_failure'],
    ['svg important white fails contrast', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="300"><text class="d" x="0" y="80" font-size="60">Dec 31</text></svg>', '.d{fill:#fff!important}'), {}, 'wcag_contrast_failure'],
    ['veil95 overlay hides required text', basePage(head + '<p class="s" style="top:600px">Dec 31</p><div style="position:fixed;inset:0;background:rgba(255,255,255,.95);pointer-events:none"></div>'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['cover all but first glyph hides required text', basePage(head + '<p class="s" style="top:600px;position:relative">Dec 31, $20<span style="position:absolute;left:28px;top:-5px;width:500px;height:70px;background:#fff"></span></p>'), { requireText: ['Dec 31, $20'] }, 'missing_required_text'],
    ['covered by other text hides required fact', basePage(head + '<p class="s" style="top:600px;position:relative">Dec 31<span style="position:absolute;inset:0;background:#fff">Jan 15</span></p>'), { requireText: ['Dec 31'] }, 'missing_required_text'],
    ['SVG viewBox 10x renders 6px', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="200" viewBox="0 0 9000 2000"><text x="0" y="200" font-size="60">Tickets at the door</text></svg>'), {}, 'thumbnail_text_unreadable'],
    ['white-on-white SVG text', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="200"><text x="0" y="80" font-size="60" fill="#fff">Tickets at the door</text></svg>'), {}, 'wcag_contrast_failure'],
  ];
  for (const [label, html, opts, expectedRule] of htmlChecks) {
    const file = path.join(dir, label.replace(/\W+/g, '_') + '.html');
    fs.writeFileSync(file, html);
    const res = await verifyPrint(file, opts);
    assert.equal(res.ok, false, `Expected fail for ${label}`);
    assert.ok(res.findings.some((f) => f.rule === expectedRule), `Expected ${expectedRule} for ${label}, got ${JSON.stringify(res.findings)}`);
  }

  // Transparent/non-occluding overlays, inline split text, abs escape, tight reveal mask, and standalone SVG poster must pass
  const passCases = [
    ['transparent gradient overlay', basePage(head + '<p class="s" style="top:600px">Dec 31</p><div style="position:fixed;inset:0;background:linear-gradient(transparent,transparent)"></div>'), { requireText: ['Dec 31'] }],
    ['grain overlay 5pct', basePage(head + '<p class="s" style="top:600px">Dec 31</p><div style="position:fixed;inset:0;opacity:.05;background-image:repeating-linear-gradient(45deg,#000 0 1px,transparent 1px 4px)"></div>'), { requireText: ['Dec 31'] }],
    ['empty svg frame on top', basePage(head + '<p class="s" style="top:600px">Dec 31</p><svg style="position:fixed;left:40px;top:40px" width="1000" height="1270"><rect x="1" y="1" width="998" height="1268" fill="none" stroke="#000"/></svg>'), { requireText: ['Dec 31'] }],
    ['inline split span text', basePage(head + '<p class="s" style="top:600px">Doors <span>9</span>PM</p>'), { requireText: ['9PM'] }],
    ['abs escapes overflow', basePage('<div style="overflow:hidden;height:20px"><p style="position:absolute;left:80px;top:400px">Dec 31</p></div>' + head), { requireText: ['Dec 31'] }],
    ['reveal mask tight line-height', basePage('<div class="s"><div style="overflow:hidden"><h1 style="line-height:.95">GALA NIGHT</h1></div><p>Dec 31</p></div>'), { requireText: ['Dec 31'] }],
    ['br split paragraph', basePage(head + '<p class="s" style="top:600px">Dec<br>31</p>'), { requireText: ['Dec 31'] }],
    ['br split heading', basePage('<div class="s"><h1>NEW YEAR<br>PARTY</h1><p>Music</p></div>'), { requireText: ['NEW YEAR PARTY'] }],
    ['tspan multiline', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="300"><text font-size="60"><tspan x="0" y="70">Dec</tspan><tspan x="0" y="150">31</tspan></text></svg>'), { requireText: ['Dec 31'] }],
    ['transition 300ms does not corrupt contrast', basePage(head + '<p class="s" style="top:600px">Dec 31</p>', '*{transition:all .3s}'), { requireText: ['Dec 31'] }],
    ['outline text visible', basePage(head + '<p class="s" style="top:600px;color:transparent;-webkit-text-stroke:2px #000">Dec 31</p>'), { requireText: ['Dec 31'] }],
    ['clip text gradient visible', basePage(head + '<p class="s" style="top:600px;background:linear-gradient(#000,#333);-webkit-background-clip:text;background-clip:text;color:transparent">Dec 31</p>'), { requireText: ['Dec 31'] }],
    ['svg important dark fill visible', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="300"><text class="d" x="0" y="80" font-size="60">Dec 31</text></svg>', '.d{fill:#000!important}'), { requireText: ['Dec 31'] }],
    ['svg superscript dy keeps word intact', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="300"><text x="0" y="80" font-size="60">Dec 31<tspan dy="-20" font-size="36">st</tspan></text></svg>'), { requireText: ['Dec 31st'] }],
    ['svg kern dx keeps word intact', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="300"><text x="0" y="80" font-size="60">NYE 2<tspan dx="3">027</tspan></text></svg>'), { requireText: ['NYE 2027'] }],
    ['svg tspan x dy newline separates words', basePage(head + '<svg style="position:absolute;left:80px;top:600px" width="900" height="300"><text x="0" y="80" font-size="60">Dec<tspan x="0" dy="80">31</tspan></text></svg>'), { requireText: ['Dec 31'] }],
    ['display contents text visible', basePage('<div class="s" style="position:relative;height:200px"><div style="position:absolute;inset:0;background:#eee"></div><div style="position:relative;font-size:44px"><h1>Gala</h1><span style="display:contents">Dec 31</span></div></div>'), { requireText: ['Dec 31'] }],
    ['high specificity important transition killed', basePage('<div class="p"><h1>Gala</h1><p class="s">Dec 31</p></div>', '.p{position:absolute;left:80px;top:80px}.p .s{transition:all 5s !important}'), { requireText: ['Dec 31'] }],
    ['emoji only decor does not fail contrast', basePage(head + '<p class="s" style="top:600px">✨</p><p class="s" style="top:680px">Dec 31</p>'), { requireText: ['Dec 31'] }],
  ];
  for (const [label, html, opts] of passCases) {
    const file = path.join(dir, 'pass-' + label.replace(/\W+/g, '_') + '.html');
    fs.writeFileSync(file, html);
    const res = await verifyPrint(file, opts);
    assert.equal(res.ok, true, `Expected pass for ${label}: ${JSON.stringify(res.findings)}`);
  }

  // Standalone SVG poster passes
  const svgPoster = path.join(dir, 'poster.svg');
  fs.writeFileSync(svgPoster, '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="#fff"/><text x="80" y="200" font-size="110">Gala</text></svg>');
  const svgRes = await verifyPrint(svgPoster, { requireText: ['Gala'] });
  assert.equal(svgRes.ok, true, JSON.stringify(svgRes.findings));

  // file:// HTML target round-trip receipt verifies cleanly (M5/M6)
  const fileUrlHtmlRc = path.join(dir, 'fileurl-html-receipt.json');
  const fileUrlHtmlRes = await verifyPrint(pathToFileURL(bleedHtml).href);
  assert.equal(fileUrlHtmlRes.ok, true);
  writePrintReceipt(fileUrlHtmlRes, fileUrlHtmlRc);
  assert.equal(verifyPrintReceipt(fileUrlHtmlRc).ok, true);

  // Fail closed when browser unavailable
  const closedRes = await verifyPrint(cleanHtml, {
    width: 1080,
    height: 1350,
    launchBrowser: async () => { throw new Error('Simulated missing Chromium'); },
  });
  assert.equal(closedRes.ok, false);
  assert.ok(closedRes.findings.some((f) => f.rule === 'browser_launch_failed'));

  // Flat raster PNG, JPEG, WebP honest mode + strict integrity (H6)
  const flatPng = path.join(dir, 'poster.png');
  fs.writeFileSync(flatPng, encodePng({ width: 108, height: 135, colorType: 2, pixelFn: () => [40, 80, 120] }));
  const pngOk = inspectRasterImage(flatPng, { width: 108, height: 135 });
  assert.equal(pngOk.ok, true);
  assert.deepEqual(pngOk.coldReadRequired, ['textContrast', 'safeMargins', 'thumbnailHierarchy', 'spellingAndFacts']);
  assert.equal(inspectRasterImage(flatPng, { width: 1080, height: 1350 }).ok, false);
  const pngTextFail = inspectRasterImage(flatPng, { width: 108, height: 135, requireText: ['Doors 8pm'] });
  assert.equal(pngTextFail.ok, false);
  assert.ok(pngTextFail.findings.some((f) => f.rule === 'flat_image_cannot_verify_text'));

  // M5: file:// URL to flat PNG routes to raster mode with honestNote
  const fileUrlRaster = await verifyPrint(pathToFileURL(flatPng).href, { width: 108, height: 135 });
  assert.equal(fileUrlRaster.mode, 'raster');
  assert.ok(fileUrlRaster.honestNote.includes('no OCR'));
  await assert.rejects(() => verifyPrint('https://example.test/poster.png'), /raster URL/i);

  const flatJpg = path.join(dir, 'poster.jpg');
  fs.writeFileSync(flatJpg, makeMinimalJpeg(1080, 1350));
  assert.equal(inspectRasterImage(flatJpg, { width: 1080, height: 1350 }).ok, true);

  const flatWebp = path.join(dir, 'poster.webp');
  fs.writeFileSync(flatWebp, makeMinimalWebpVp8x(1080, 1350));
  assert.equal(inspectRasterImage(flatWebp, { width: 1080, height: 1350 }).ok, true);

  // H6 corrupted/truncated rasters must fail integrity
  const truncJpg = path.join(dir, 'trunc.jpg');
  fs.writeFileSync(truncJpg, Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x05, 0x46, 0x04, 0x38, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]));
  assert.equal(inspectRasterImage(truncJpg, { width: 1080, height: 1350 }).ok, false);

  const vp8xOnly = path.join(dir, 'vp8x-only.webp');
  const vpBuf = Buffer.alloc(30);
  vpBuf.write('RIFF', 0);
  vpBuf.writeUInt32LE(999999, 4);
  vpBuf.write('WEBPVP8X', 8);
  vpBuf.writeUInt32LE(10, 16);
  vpBuf.writeUIntLE(1079, 24, 3);
  vpBuf.writeUIntLE(1349, 27, 3);
  fs.writeFileSync(vp8xOnly, vpBuf);
  assert.equal(inspectRasterImage(vp8xOnly, { width: 1080, height: 1350 }).ok, false);

  const badInterlacedPng = path.join(dir, 'interlaced-bad.png');
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(1080, 0);
  ih.writeUInt32BE(1350, 4);
  ih[8] = 8;
  ih[9] = 2;
  ih[12] = 1;
  fs.writeFileSync(badInterlacedPng, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ih),
    pngChunk('IDAT', Buffer.from('garbage')),
    pngChunk('IEND', Buffer.alloc(0)),
  ]));
  assert.equal(inspectRasterImage(badInterlacedPng, { width: 1080, height: 1350 }).ok, false);

  // Interlaced PNG stub with valid zlib stream but wrong Adam7 byte count fails
  const stubInterlaced = path.join(dir, 'interlaced-stub.png');
  fs.writeFileSync(stubInterlaced, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ih),
    pngChunk('IDAT', zlib.deflateSync(Buffer.from([0]))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]));
  assert.equal(inspectRasterImage(stubInterlaced, { width: 1080, height: 1350 }).ok, false);

  // WebP with VP8X + ANIM metadata and no frames fails
  const animNoFrames = path.join(dir, 'anim-no-frames.webp');
  const wc = (type, data) => {
    const s = Buffer.alloc(4);
    s.writeUInt32LE(data.length, 0);
    return Buffer.concat([Buffer.from(type), s, data, Buffer.alloc(data.length & 1)]);
  };
  const vp8xAnim = Buffer.alloc(10);
  vp8xAnim[0] = 2;
  vp8xAnim.writeUIntLE(1079, 4, 3);
  vp8xAnim.writeUIntLE(1349, 7, 3);
  const animBody = Buffer.concat([Buffer.from('WEBP'), wc('VP8X', vp8xAnim), wc('ANIM', Buffer.alloc(6))]);
  const animSz = Buffer.alloc(4);
  animSz.writeUInt32LE(animBody.length, 0);
  fs.writeFileSync(animNoFrames, Buffer.concat([Buffer.from('RIFF'), animSz, animBody]));
  assert.equal(inspectRasterImage(animNoFrames, { width: 1080, height: 1350 }).ok, false);
});

test('final-gate packet firewall, 3-way independence, H1/H2/M7/M8, honest drops, selection, and checkReview co-fixer guard', (t) => {
  const dir = makeTempDir(t, 'mira-fg-');
  const skels = writeArchetypePngs(dir);
  const { job, compA } = makePhase2Job(t, dir, skels);

  // Packet firewall strips coaching history and internals
  const packet = buildFinalGatePacket(job);
  const raw = JSON.stringify(packet);
  assert.equal(packet.firewall.blind, true);
  assert.equal('creation' in packet, false);
  assert.equal('review' in packet, false);
  assert.ok(!raw.includes('director-claude'));
  assert.ok(!raw.includes('decorative em-dash split phrasing'));
  assert.ok(!raw.includes('Low contrast over doorway shadow'));
  assert.ok(raw.includes('keep-hours'));
  assert.ok(raw.includes('No neon stock overlays.'));
  assert.ok(Array.isArray(packet.requiredFinalGateFields));

  assert.equal(checkFinalGate(job, { requireSelection: true }).ok, true);

  // 2 passing + 1 honestly dropped slot passes with warning ("never pad to 3")
  const twoPass = structuredClone(job);
  twoPass.finalGate.directions[2].status = 'drop';
  twoPass.finalGate.directions[2].droppedReason = 'Card grid failed cold thumbnail readability check twice.';
  const twoPassRes = checkFinalGate(twoPass, { requireSelection: true });
  assert.equal(twoPassRes.ok, true, JSON.stringify(twoPassRes.failures));
  assert.ok(twoPassRes.warnings.some((w) => /never pad to 3/i.test(w)));

  // M7: dropping an over-cap slot clears retryCapExceeded
  const dropOverCap = structuredClone(job);
  Object.assign(dropOverCap.finalGate.directions[2], {
    status: 'drop',
    droppedReason: 'Contrast still fails after three polish passes.',
    polishRetriesUsed: 3,
  });
  const dropOverCapRes = checkFinalGate(dropOverCap, { requireSelection: true });
  assert.equal(dropOverCapRes.ok, true, JSON.stringify(dropOverCapRes.failures));
  assert.equal(dropOverCapRes.summary.retryCapExceeded, false);

  // Valid blend selection
  const blend = structuredClone(job);
  blend.finalGate.selection = {
    by: 'user',
    mode: 'blend',
    selectedIds: ['A', 'B'],
    blendNotes: 'Use A doorway hero framing with B compact sidebar schedule.',
    userWords: 'Blend A and B for our front screen.',
  };
  assert.equal(checkFinalGate(blend, { requireSelection: true }).ok, true);

  // Non-Latin thesis/bestFor/biggestRisk accepted
  const jp = structuredClone(job);
  jp.finalGate.directions[0].thesis = '入口の写真から今夜のレコード予定へ直接つなぐ構成にする';
  jp.finalGate.directions[0].bestFor = '今夜行くかどうかを決めたい初めてのお客様';
  jp.finalGate.directions[0].biggestRisk = '大きな写真のせいで価格が画面下に隠れてしまう';
  assert.equal(checkFinalGate(jp, { requireSelection: true }).ok, true, JSON.stringify(checkFinalGate(jp, { requireSelection: true }).failures));

  // Omitted proofLane still falls back to director card default ('dom' for web)
  const noLane = structuredClone(job);
  delete noLane.director.proofLane;
  const flatPng = path.join(dir, 'flat-dom-test.png');
  fs.writeFileSync(flatPng, encodePng({ width: 40, height: 40, colorType: 2, pixelFn: () => [90, 90, 90] }));
  const flatRc = path.join(dir, 'flat-dom-test.json');
  writePrintReceipt(inspectRasterImage(flatPng), flatRc);
  noLane.finalGate.directions[0].renderPaths = [flatPng];
  noLane.finalGate.directions[0].proofPath = flatRc;
  assert.equal(checkFinalGate(noLane, { requireSelection: true }).ok, false);

  // H2: flat raster receipt on proofLane: dom fails
  const unrelatedPng = path.join(dir, 'tiny-3x3.png');
  fs.writeFileSync(unrelatedPng, encodePng({ width: 3, height: 3, colorType: 2, pixelFn: () => [7, 7, 7] }));
  const rasterRc = path.join(dir, 'tiny-raster-receipt.json');
  writePrintReceipt(inspectRasterImage(unrelatedPng), rasterRc);

  const mutations = [
    ['self-reviewer judge', (j) => { j.finalGate.judge = 'Mira Judge'; }, /cannot be the builder/],
    ['judge matches Stage 4 director', (j) => { j.finalGate.judge = 'director-claude'; }, /same Stage 4 Field Director/],
    ['judge same model family as builder', (j) => { j.finalGate.modelFamily = 'Gemini 4'; }, /modelFamily/],
    ['independentContext false', (j) => { j.finalGate.independentContext = false; }, /independentContext/],
    ['blindFirewallConfirmed false', (j) => { j.finalGate.blindFirewallConfirmed = false; }, /blindFirewallConfirmed/],
    ['canaryChecked false', (j) => { j.finalGate.canaryChecked = false; }, /canaryChecked/],
    ['canaryPassedDecoy true', (j) => { j.finalGate.canaryPassedDecoy = true; }, /Canary failed/],
    ['canaryPassedDecoy string false', (j) => { j.finalGate.canaryPassedDecoy = 'false'; }, /canaryPassedDecoy/],
    ['maxPolishRetries over cap', (j) => { j.finalGate.maxPolishRetries = 5; }, /maxPolishRetries/],
    ['polishRetriesUsed over cap on passing slot', (j) => { j.finalGate.directions[0].polishRetriesUsed = 3; }, /retry cap/],
    ['pending slot blocks', (j) => { j.finalGate.directions[1].status = 'pending'; }, /status must be/],
    ['drop missing reason', (j) => { j.finalGate.directions[2].status = 'drop'; j.finalGate.directions[2].droppedReason = 'bad'; }, /droppedReason/],
    ['all dropped fails', (j) => {
      for (const s of j.finalGate.directions) {
        s.status = 'drop';
        s.droppedReason = 'Failed cold readability and slop rules twice.';
      }
    }, /All directions dropped/],
    ['prescanPassed false', (j) => { j.finalGate.directions[0].prescanPassed = false; }, /prescanPassed/],
    ['H2 missing proofPath', (j) => { j.finalGate.directions[0].proofPath = ''; }, /requires proofPath/],
    ['H2 missing renderPaths', (j) => { j.finalGate.directions[0].renderPaths = []; }, /requires renderPaths/],
    ['H2 reused proofPath across slots', (j) => { j.finalGate.directions[1].proofPath = j.finalGate.directions[0].proofPath; }, /Duplicate proofPath/],
    ['H2 mismatched receipt target', (j) => { j.finalGate.directions[0].renderPaths = [j.finalGate.directions[1].renderPaths[0]]; }, /does not match any path in renderPaths/],
    ['H2 raster receipt on dom lane', (j) => { j.finalGate.directions[0].renderPaths = [unrelatedPng]; j.finalGate.directions[0].proofPath = rasterRc; }, /proofLane is "dom"/],
    ['duplicate/color-swapped passing skeleton', (j) => { j.finalGate.directions[1].skeletonPath = skels.inverted; }, /Wireframe overlap/],
    ['selection by Mira', (j) => { j.finalGate.selection.by = 'mira'; }, /selection\.by/],
    ['selection picks dropped slot', (j) => {
      j.finalGate.directions[2].status = 'drop';
      j.finalGate.directions[2].droppedReason = 'Failed visual hierarchy at phone size.';
      j.finalGate.selection.selectedIds = ['C'];
    }, /not a passing slot/],
    ['blend with 1 id', (j) => {
      j.finalGate.selection.mode = 'blend';
      j.finalGate.selection.selectedIds = ['A'];
      j.finalGate.selection.blendNotes = 'Combine A header with B sidebar navigation.';
    }, /at least 2/],
    ['blend missing notes', (j) => {
      j.finalGate.selection.mode = 'blend';
      j.finalGate.selection.selectedIds = ['A', 'B'];
      j.finalGate.selection.blendNotes = '';
    }, /blendNotes/],
  ];
  for (const [label, mutate, pattern] of mutations) {
    const copy = structuredClone(job);
    mutate(copy);
    const res = checkFinalGate(copy, { requireSelection: true });
    assert.equal(res.ok, false, `Expected failure for ${label}`);
    assert.match(res.failures.join('\n'), pattern, label);
  }

  // H1: checkCreation and checkReview both fail when finalGate deleted, canary failed, or selection removed
  for (const [label, mutate] of [
    ['finalGate deleted', (j) => { delete j.finalGate; }],
    ['canaryPassedDecoy true', (j) => { j.finalGate.canaryPassedDecoy = true; }],
    ['no owner selection', (j) => { j.finalGate.selection = {}; j.finalGate.verdict = 'ready_for_selection'; }],
  ]) {
    const bad = structuredClone(job);
    mutate(bad);
    assert.equal(checkCreation(bad).ok, false, `checkCreation should fail for ${label}`);
    assert.equal(checkReview(bad).ok, false, `checkReview should fail for ${label}`);
  }

  // Tampered slot proofPath receipt fails checkFinalGate
  fs.appendFileSync(compA.targetFiles, '\n<!-- tamper -->');
  const tampered = checkFinalGate(job, { requireSelection: true });
  assert.equal(tampered.ok, false);
  assert.ok(tampered.failures.some((f) => /receipt check failed/i.test(f)));

  // Escalation paths in computeNextStep
  const retryCap = structuredClone(job);
  retryCap.finalGate.directions[1].polishRetriesUsed = 3;
  assert.equal(computeNextStep(retryCap).state, 'ESCALATE_HUMAN');

  const allDropped = structuredClone(job);
  for (const s of allDropped.finalGate.directions) {
    s.status = 'drop';
    s.droppedReason = 'Dropped after two failed visual review rounds.';
  }
  assert.equal(computeNextStep(allDropped).state, 'ESCALATE_HUMAN');

  // C1: pending (unjudged) populated slots must NOT set allDropped or escalate to human
  const allPending = structuredClone(job);
  for (const s of allPending.finalGate.directions) {
    s.status = 'pending';
  }
  const allPendingRes = checkFinalGate(allPending);
  assert.equal(allPendingRes.summary.allDropped, false);
  assert.equal(computeNextStep(allPending).state, 'FINAL_GATE');

  // checkReview co-fixer guard rejects Stage 4 reviewer reusing itself as final reviewer
  const coFixer = structuredClone(job);
  coFixer.review.reviewer = 'director-claude';
  assert.equal(checkReview(coFixer).ok, false);
  assert.ok(checkReview(coFixer).failures.some((f) => /same Stage 4 Field Director/i.test(f)));
});

test('Phase 2 CLI commands validate flags, exit 2 on invalid JSON, and scope briefs properly (H8, L2)', (t) => {
  const dir = makeTempDir(t, 'mira-p2-cli-');
  const skels = writeArchetypePngs(dir);
  const { job } = makePhase2Job(t, dir, skels);
  const jobFile = path.join(dir, 'job.json');
  fs.writeFileSync(jobFile, JSON.stringify(job, null, 2));

  // L2: tweak brief omits heavy-only commands; light non-raster brief numbers steps sequentially
  const tweakBrief = buildPortableBrief({ brief: 'fix a typo on the hours page' });
  assert.equal(tweakBrief.scope, 'tweak');
  assert.ok(!tweakBrief.markdown.includes('check-divergence'), 'tweak brief should not list check-divergence');
  assert.ok(!tweakBrief.markdown.includes('check-final-gate'), 'tweak brief should not list check-final-gate');
  const lightBrief = buildPortableBrief({ brief: 'Polish the existing restaurant website menu colors' });
  const stepNums = [...lightBrief.markdown.matchAll(/^(\d+)\.\s+`node _tools\/mira\.mjs/gm)].map((m) => Number(m[1]));
  assert.deepEqual(stepNums, stepNums.map((_, i) => i + 1), `Expected sequential numbering, got ${stepNums}`);

  const divOk = spawnSync(process.execPath, [CLI, 'check-divergence', skels.fullBleed, skels.typographic, skels.modular], { encoding: 'utf8' });
  assert.equal(divOk.status, 0, divOk.stderr);

  const divFail = spawnSync(process.execPath, [CLI, 'check-divergence', skels.fullBleed, skels.colorSwap], { encoding: 'utf8' });
  assert.equal(divFail.status, 1);

  const divJob = spawnSync(process.execPath, [CLI, 'check-divergence', jobFile], { encoding: 'utf8' });
  assert.equal(divJob.status, 0, divJob.stderr);

  // H8: trailing/unknown flags fail closed with exit 2
  assert.equal(spawnSync(process.execPath, [CLI, 'check-divergence', jobFile, '--max-overlap'], { encoding: 'utf8' }).status, 2);

  const badJson = path.join(dir, 'bad.json');
  fs.writeFileSync(badJson, '{nope');
  for (const sub of ['check-divergence', 'check-final-gate', 'final-gate-packet', 'check-tally', 'next']) {
    const r = spawnSync(process.execPath, [CLI, sub, badJson], { encoding: 'utf8' });
    assert.equal(r.status, 2, `${sub} invalid JSON exited ${r.status}`);
  }

  const fgPacketOut = path.join(dir, 'fg-packet.json');
  const fgPacketRes = spawnSync(process.execPath, [CLI, 'final-gate-packet', jobFile, '--out', fgPacketOut], { encoding: 'utf8' });
  assert.equal(fgPacketRes.status, 0, fgPacketRes.stderr);
  assert.equal('creation' in JSON.parse(fs.readFileSync(fgPacketOut, 'utf8')), false);

  const fgInside = spawnSync(process.execPath, [CLI, 'final-gate-packet', jobFile, '--out', path.join(REPO_ROOT, 'fg-bad.json')], { encoding: 'utf8' });
  assert.notEqual(fgInside.status, 0);
  assert.match(fgInside.stderr, /outside/i);

  const fgCheck = spawnSync(process.execPath, [CLI, 'check-final-gate', '--require-selection', jobFile], { encoding: 'utf8' });
  assert.equal(fgCheck.status, 0, fgCheck.stderr);
  assert.equal(JSON.parse(fgCheck.stdout).ok, true);

  // H8: boolean = form enforces flag or rejects invalid values (never silently turns off)
  const noSelJob = structuredClone(job);
  noSelJob.finalGate.selection = { by: '', mode: '', selectedIds: [], blendNotes: '', userWords: '' };
  noSelJob.finalGate.verdict = 'ready_for_selection';
  const noSelFile = path.join(dir, 'nosel.json');
  fs.writeFileSync(noSelFile, JSON.stringify(noSelJob));
  for (const flag of ['--require-selection', '--require-selection=true', '--require-selection=1']) {
    const r = spawnSync(process.execPath, [CLI, 'check-final-gate', noSelFile, flag], { encoding: 'utf8' });
    assert.equal(r.status, 1, `Expected exit 1 for ${flag}, got ${r.status}`);
  }
  assert.equal(spawnSync(process.execPath, [CLI, 'check-final-gate', noSelFile, '--require-selection=maybe'], { encoding: 'utf8' }).status, 2);

  const poster = path.join(dir, 'poster.html');
  fs.writeFileSync(poster, `<!doctype html><html><body style="margin:0;width:1080px;height:1350px;background:#101820;color:#f5f5f5;padding:72px;box-sizing:border-box;font-family:system-ui"><h1 style="font-size:96px;margin:0">Night Jazz</h1><p style="font-size:36px">Doors 8pm</p><p style="font-size:36px">241 Main St</p></body></html>`);
  const receiptOut = path.join(dir, 'poster-receipt.json');
  const vpRes = spawnSync(process.execPath, [
    CLI, 'verify-print', poster,
    '--width', '1080', '--height', '1350',
    '--require-text', 'Doors 8pm', '--require-text', '241 Main St',
    '--receipt', receiptOut,
  ], { encoding: 'utf8' });
  assert.equal(vpRes.status, 0, vpRes.stderr || vpRes.stdout);
  assert.equal(JSON.parse(vpRes.stdout).ok, true);

  // H8: missing flag values, equals form, and typo flags
  assert.equal(spawnSync(process.execPath, [CLI, 'verify-print', poster, '--safe-margin'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [CLI, 'verify-print', poster, '--job'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [CLI, 'verify-print', poster, '--require-txt', 'ZZZ-NOT-THERE'], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [CLI, 'verify-print', poster, '--require-text=ZZZ-NOT-THERE'], { encoding: 'utf8' }).status, 1);

  const vrRes = spawnSync(process.execPath, [CLI, 'verify-receipt', receiptOut, poster], { encoding: 'utf8' });
  assert.equal(vrRes.status, 0, vrRes.stderr || vrRes.stdout);
  assert.equal(JSON.parse(vrRes.stdout).ok, true);

  const vpInside = spawnSync(process.execPath, [CLI, 'verify-print', poster, '--receipt', path.join(REPO_ROOT, 'bad-print-receipt.json')], { encoding: 'utf8' });
  assert.notEqual(vpInside.status, 0);
  assert.match(vpInside.stderr, /outside/i);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'bad-print-receipt.json')), false);
});
