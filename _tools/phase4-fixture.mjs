import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
export { makeTempDir } from './temp-fixture.mjs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, EVIDENCE_DIR, loadAllEvidence } from './lib/evidence.mjs';
import { CRAFT_POLISH_CHECKLIST } from './lib/craft-polish.mjs';
import { verifyStatic, writeReceipt } from './lib/verify.mjs';
import { createJobTemplate } from './lib/brief.mjs';
import { checkedFlags, roughPaths, artifacts, sealReview, critique } from './proof-fixture.mjs';

const MIRA_CLI = path.join(REPO_ROOT, '_tools', 'mira.mjs');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function pngChunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(zlib.crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

function encodePng({ width, height, colorType = 2, extraChunks = [], pixelFn }) {
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = Buffer.alloc(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + stride);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const px = pixelFn(x, y);
      const dst = row + 1 + x * bpp;
      raw[dst] = px[0];
      raw[dst + 1] = px[1];
      raw[dst + 2] = px[2];
      if (bpp === 4) raw[dst + 3] = px[3] ?? 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, colorType, 0, 0, 0], 8);
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    ...extraChunks.map(([type, data]) => pngChunk(type, data)),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function writePngFile(filePath, { width, height, colorType = 2, extraChunks = [], shade = 90 } = {}) {
  const png = encodePng({
    width,
    height,
    colorType,
    extraChunks,
    pixelFn: (x, y) => (colorType === 6
      ? [shade, (x * 5) & 0xff, (y * 3) & 0xff, x < 10 ? 180 : 255]
      : [shade, (x * 3) & 0xff, (y * 2) & 0xff]),
  });
  fs.writeFileSync(filePath, png);
  return filePath;
}

function parsePngChunks(buf) {
  assert.ok(buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE), 'Invalid PNG signature');
  const chunkTypes = [];
  let width = 0;
  let height = 0;
  let offset = 8;
  while (offset < buf.length) {
    assert.ok(offset + 12 <= buf.length, 'Truncated PNG chunk header');
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('latin1', offset + 4, offset + 8);
    const dataEnd = offset + 8 + length;
    assert.ok(dataEnd + 4 <= buf.length, `Truncated PNG chunk ${type}`);
    const expectedCrc = zlib.crc32(buf.subarray(offset + 4, dataEnd));
    assert.equal(buf.readUInt32BE(dataEnd), expectedCrc, `CRC mismatch on chunk ${type}`);
    if (type === 'IHDR') {
      width = buf.readUInt32BE(offset + 8);
      height = buf.readUInt32BE(offset + 12);
    }
    chunkTypes.push(type);
    offset = dataEnd + 4;
    if (type === 'IEND') break;
  }
  return { width, height, chunkTypes };
}

function execCli(args) {
  try {
    const stdout = execFileSync(process.execPath, [MIRA_CLI, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: String(err.stdout || ''),
      stderr: String(err.stderr || ''),
    };
  }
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

function makeDistinctSkeletons(dir) {
  const save = (name, pixelFn) => {
    const file = path.join(dir, `${name}.png`);
    fs.writeFileSync(file, encodePng({ width: 64, height: 64, colorType: 2, pixelFn }));
    return file;
  };
  return [
    save('skel-a', (x, y) => (y < 32 ? [25, 25, 25] : [245, 245, 245])),
    save('skel-b', (x, y) => (x < 18 ? [25, 25, 25] : (y >= 16 && y < 24 && x >= 24 && x < 56 ? [90, 90, 90] : [245, 245, 245]))),
    save('skel-c', (x, y) => (
      (x >= 34 && x < 60 && y >= 4 && y < 24) ||
      (x >= 4 && x < 28 && y >= 36 && y < 60) ||
      (x >= 36 && x < 60 && y >= 36 && y < 60)
        ? [35, 35, 35]
        : [245, 245, 245]
    )),
  ];
}

function makeChecklist(overrides = {}) {
  const out = {};
  for (const item of CRAFT_POLISH_CHECKLIST) out[item.id] = true;
  return { ...out, ...overrides };
}

function makeDirectedJob() {
  const ids = validLessonIds(3);
  const job = createJobTemplate({ brief: 'Redesign website for a neighbourhood vinyl bar' });
  // This fixture models saved jobs from before mandatory winner polish and concept packets.
  delete job.workflowVersion;
  delete job.creation.polish;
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
    overlay: {
      niche: 'neighbourhood vinyl listening bar website',
      leadersCited: [
        'Leader A (https://leader-a.example.test)',
        'Leader B (https://leader-b.example.test)',
        'Leader C (https://leader-c.example.test)',
      ],
      nicheLaws: [
        'Show verified entrance door and tonight opening time above fold (Leader A).',
        'Keep drink pricing and schedule legible in tabular columns (Leader B).',
        'Place brand header above any action button on 390px phones (Leader C).',
      ],
      nicheSlopTells: [
        'Neon synthesizer stock art unrelated to the real wood room.',
        'Centered stacked lines with identical weight and spacing.',
        'Fake QR placeholder boxes or unverified happy hour prices.',
      ],
      mustCarryFacts: ['Opens at 8pm Tue-Sun', 'Blue-door entrance photo'],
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
    },
  };

  job.creation.author = 'mira';
  job.creation.authorModelFamily = 'gemini';
  return job;
}

function makeCompleteHeavyJob(t, dir, skels = makeDistinctSkeletons(dir)) {
  const job = makeDirectedJob();
  const paths = roughPaths(t);
  const site = makeDomReceiptForFile(dir, 'site.html');
  const compA = makeDomReceiptForFile(dir, 'comp-a.html');
  const compB = makeDomReceiptForFile(dir, 'comp-b.html');
  const compC = makeDomReceiptForFile(dir, 'comp-c.html');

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
        skeletonPath: skels[0],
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
        skeletonPath: skels[1],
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
        skeletonPath: skels[2],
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

  Object.assign(job.creation, {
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
      '390': { checked: true, horizontalOverflowPx: 0 },
      '768': { checked: true, horizontalOverflowPx: 0 },
      '1440': { checked: true, horizontalOverflowPx: 0 },
    },
    contrast: { minTextRatio: 5.4, minUiRatio: 3.3 },
    typography: { families: ['Bricolage Grotesque', 'Plus Jakarta Sans'] },
    interactiveStates: { hover: true, focus: true, loading: true, empty: true, error: true, retry: true, done: true },
    reducedMotionChecked: true,
    slopFlags: checkedFlags(),
    ...site,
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

  return { job, site, comps: [compA, compB, compC] };
}

function makeValidDomPolish(dir, { required = true } = {}) {
  const mobilePng = writePngFile(path.join(dir, 'polish-mobile-390.png'), { width: 390, height: 844, shade: 70 });
  const desktopPng = writePngFile(path.join(dir, 'polish-desktop-1440.png'), { width: 1440, height: 900, shade: 140 });
  const artifactPath = path.join(dir, 'site.html');
  const afterContent = fs.readFileSync(artifactPath);
  const beforeSha = sha256(Buffer.from('<main><a class="cta">Reserve</a><h1>Blue Door Vinyl</h1></main>\n'));
  const afterSha = sha256(afterContent);

  return {
    mobilePng,
    desktopPng,
    artifactPath,
    beforeSha,
    afterSha,
    polish: {
      required,
      passesUsed: 1,
      inspectedViews: [mobilePng, desktopPng],
      artifactPath,
      beforeArtifactSha256: beforeSha,
      afterArtifactSha256: afterSha,
      checklist: makeChecklist(),
      defectsFound: [
        {
          checkId: 'mobileHeaderOrder',
          viewport: '390px',
          observation: 'Reserve button rendered above the Blue Door Vinyl header on 390px.',
          fixApplied: 'Moved brand title ahead of primary Reserve CTA in mobile flex order.',
          verified: true,
        },
      ],
      keepsPreserved: true,
      verdict: 'pass',
    },
  };
}

function addPairedViews(job, dir) {
  for (const [i, slot] of job.finalGate.directions.entries()) {
    slot.renderPaths.push(
      writePngFile(path.join(dir, slot.id + '-390.png'), { width: 390, height: 844, shade: 60 + i }),
      writePngFile(path.join(dir, slot.id + '-1440.png'), { width: 1440, height: 900, shade: 120 + i }),
    );
  }
}

export {
  validLessonIds, makeDirectedJob, makeMinimalJpeg,
  PNG_SIGNATURE, sha256, pngChunk, encodePng, writePngFile, parsePngChunks,
  execCli, makeDomReceiptForFile, makeChecklist, makeCompleteHeavyJob, makeValidDomPolish, addPairedViews,
};
