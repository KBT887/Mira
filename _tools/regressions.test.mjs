import { checkedFlags, roughPaths, artifacts, sealReview, captureScreens, critique } from './proof-fixture.mjs';
import test from 'node:test';
import { hasBrowser } from './lib/browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeTempDir } from './temp-fixture.mjs';
import { join } from 'node:path';
import { createJobTemplate, buildPortableBrief } from './lib/brief.mjs';
import { captureReviewProof, checkDirection, checkCreation, checkReview } from './lib/gates.mjs';
import { inferIndustry, assessBriefClarity } from './lib/routing.cjs';
import { selectLessons } from './lib/select.mjs';
import { verifyStatic, verifyTarget, verifyReceipt, writeReceipt } from './lib/verify.mjs';
import { lintCopy } from './lib/copy-tells.mjs';
import { validateLedger } from './lib/learning-loop.mjs';

const browser = await hasBrowser();
const venue = 'Design a restaurant website for guests checking opening hours';

function heavyJob(brief = venue) {
  const job = createJobTemplate({ brief });
  // Exercise the original, unversioned research and proof contract.
  delete job.workflowVersion;
  delete job.creation.polish;
  const marine = job.industry === 'unfamiliar';
  const fact = marine ? 'wave height' : 'opening time';
  const d = job.direction;
  d.peopleProblem = 'Outdated listings obscure the latest ' + fact;
  d.nextDecision = 'Decide whether to leave now.';
  d.understanding = {
    whatIsCreated: brief, audience: marine ? 'Sailors on the lake' : 'First-time diners',
    currentProblem: d.peopleProblem, targetOutcome: d.nextDecision,
    missingInfo: 'No missing data in this fixture.',
    successCriteria: 'Read the ' + fact + ' and its source on a phone.',
  };
  d.sources = ['report', 'notice'].map(name => ({
    url: 'https://example.test/' + name, observedAt: '2026-12-01',
    observation: 'Confirmed the current ' + fact, status: 'verified',
  }));
  d.competitors = d.competitors.map((_, i) => ({
    name: 'Example ' + i, barObserved: 'Dated updates', gapToBeat: 'Source buried below the fold',
  }));
  d.modernReferences = {
    scrapedLeaders: [
      { url: 'https://leader-1.example.test', typographyObserved: 'Neo-grotesk sans + tabular mono', whyItWorks: 'Surfaces real status above fold with single primary action.', whatNotToCopy: 'Do not copy brand assets or wording.' },
      { url: 'https://leader-2.example.test', typographyObserved: 'Geometric sans display + body', whyItWorks: 'Fast mobile tap targets and crisp contrast on dark surface.', whatNotToCopy: 'Do not copy exact page layout.' },
    ],
    visualReferences: [
      { source: 'local-design-library', titleOrQuery: 'modern minimal web', takeaway: 'Tight spatial grouping and zero decorative chrome.' },
      { source: 'mobbin-mcp', titleOrQuery: 'ios live status bar', takeaway: 'High-contrast active state pill and direct date navigation.' },
    ],
    uiLibraries: [
      { library: 'transitions.dev', stack: 'html', use: 'Lean CSS interaction transitions without adding React', licenseNote: 'Commercial use permitted' },
    ],
    aestheticEraCheck: 'Contemporary 2026 UI anchored in live scraped leaders and Mobbin references rather than antique defaults.',
  };
  d.thesis = 'Pair the latest ' + fact + ' with a dated source above the fold.';
  d.paletteOrigin = marine ? 'Buoy hull and water' : 'Door paint and window decals';
  d.swapTestPassed = true;
  for (const lesson of d.appliedLessons) {
    lesson.whyItApplies = 'A stale ' + fact + ' changes the departure decision.';
    lesson.choice = 'Show the dated source beside the value.';
    lesson.rejected = 'Undated summary';
  }
  if (d.placeCheck) Object.assign(d.placeCheck, {
    mapsChecked: true, satelliteChecked: true, streetViewDate: '2026-11',
    currentTenantConfirmed: true, entranceObserved: true, interiorObserved: true,
    offeringsAndHoursVerified: true, stockUsedAsPlaceProof: false,
  });
  if (d.toolCheck) Object.assign(d.toolCheck, {
    realComplaints: ['Guests see old hours offline.'], interruptionRecoveryPlan: 'Show cache age and retry on reconnect.',
  });
  return job;
}

function completeCreation(t, job) {
  const c = job.creation;
  Object.assign(c, artifacts(t));
  const paths = roughPaths(t);
  for (const [i, rough] of c.roughs.entries()) {
    rough.skeletonPath = paths[i];
    const axis = { A: 'entrance', B: 'menu', C: 'hours' }[rough.name];
    Object.assign(rough, {
      skeleton: axis, greySkeletonChecked: true, sequence: axis + ' first',
      unitOfInteraction: axis, divisionOfLabour: 'Guest explores ' + axis,
      entryPoint: axis, commitmentPoint: 'Confirm ' + axis,
      weakness: 'Leading with ' + axis + ' pushes the address down.',
    });
  }
  c.directionChallenge = {
    chosenRough: 'C', whyItWinsAgainstObjectives: 'Guests see current hours immediately.',
    whatWasRemoved: ['Opening animation'],
  };
  for (const vp of Object.values(c.viewports)) Object.assign(vp, { checked: true, horizontalOverflowPx: 0 });
  c.contrast = { minTextRatio: 21, minUiRatio: 21 };
  c.typography.families = ['Arial'];
  for (const state of Object.keys(c.interactiveStates)) c.interactiveStates[state] = true;
  c.reducedMotionChecked = true;
  c.slopFlags = checkedFlags();
}

function rejects(result, reason) {
  assert.equal(result.ok, false, String(reason));
  assert.match(result.failures.join('\n'), reason);
}

test('R-01 Venue facts require current place evidence and a defined audience', () => {
  for (const industry of ['hospitality', 'place']) {
    const job = heavyJob();
    job.industry = industry;
    assert.deepEqual(checkDirection(job).failures, []);
    for (const [field, value, reason] of [
      ['stockUsedAsPlaceProof', true, /stock/i],
      ['mapsChecked', false, /mapsChecked/],
      ['streetViewDate', '', /Street View/],
      ['currentTenantConfirmed', false, /current-tenant/],
    ]) {
      const bad = structuredClone(job);
      bad.direction.placeCheck[field] = value;
      rejects(checkDirection(bad), reason);
    }
    delete job.direction.understanding;
    rejects(checkDirection(job), /direction\.understanding/);
  }
});

test('R-02 December 2026 Moon guide excludes commercial lessons', () => {
  const brief = 'Design an interactive field guide to the Moon for December 2026 that works on my phone.';
  const selected = selectLessons({ brief });
  const portable = buildPortableBrief({ brief });
  assert.equal(selected.industry, 'editorial');
  assert.equal(portable.industry, 'editorial');
  assert.equal(portable.mode, 'read');
  const banned = /\b(rentals?|car hire|prices?|pricing|checkout|cart)\b/i;
  assert.ok(selected.lessons.length > 0);
  for (const l of selected.lessons) assert.doesNotMatch([l.title, l.when, l.do, l.check].join(' '), banned);
  const lessons = portable.markdown.split('## Verified Master Lessons for This Brief')[1];
  assert.match(lessons, /chart|data visualization/i);
  assert.doesNotMatch(lessons, banned);
});

function webFixture(t) {
  const dir = makeTempDir(t, 'mira-regression-');
  const target = join(dir, 'index.html');
  const draw = outline => writeFileSync(target, '<!doctype html><style>' +
    'body{background:white;color:black;margin:20px}button{background:black;color:white;padding:16px;border:0}' +
    'button:focus-visible{outline:' + outline + ';outline-offset:4px}</style>' +
    '<main id="visit"><p id="hours">Opening hours</p><button id="open" onclick="hours.textContent=\'Open at noon\'">Show hours</button></main>');
  return { target, receipt: join(dir, 'receipt.json'), draw };
}

test('R-03 Keyboard focus must change visible pixels', { skip: !browser }, async t => {
  const { target, draw } = webFixture(t);
  for (const outline of ['none', '3px solid white', '3px solid black']) {
    draw(outline);
    const result = await verifyTarget(target, { requireBrowser: true });
    const visible = outline === '3px solid black';
    assert.equal(result.ok, visible, JSON.stringify(result.browser.findings));
    assert.equal(result.browser.findings.some(f => f.rule === 'focus_invisible'), !visible);
    for (const scheme of ['light', 'dark']) {
      for (const width of [320, 390, 768, 1440]) {
        const report = result.browser.schemes[scheme][width];
        assert.ok(report, 'Missing browser report for ' + scheme + ' at ' + width);
        assert.equal(report.focusExpected, 1);
        assert.equal(report.focusChecked, 1);
        assert.equal(report.minFocusRatio, visible ? 21 : 1);
      }
    }
  }
});

test('R-04 Web creation requires a live receipt bound to the current files', { skip: !browser }, async t => {
  const { target, receipt, draw } = webFixture(t);
  draw('3px solid black');
  const job = heavyJob();
  completeCreation(t, job);
  job.creation.targetFiles = target;
  rejects(checkCreation(job), /receiptPath/);
  job.creation.receiptPath = receipt;
  const report = verifyStatic(target);
  assert.equal(report.ok, true);
  writeReceipt(report, receipt);
  rejects(checkCreation(job), /browser verification/i);
  const live = await verifyTarget(target, { requireBrowser: true });
  assert.equal(live.ok, true, JSON.stringify(live.browser.findings));
  writeReceipt(live, receipt);
  assert.deepEqual(checkCreation(job).failures, []);
  draw('3px solid white');
  rejects(checkCreation(job), /changed file/i);
});

test('R-05 Unfamiliar domains need research and vague briefs need clarification', () => {
  const brief = 'Design a live marine buoy wave and weather telemetry guide for Great Lakes sailors';
  assert.equal(inferIndustry(brief), 'unfamiliar');
  const vague = assessBriefClarity('make my thing look cleaner');
  assert.equal(vague.industry, 'unfamiliar');
  assert.equal(vague.clear, false);
  const job = heavyJob(brief);
  delete job.direction.unfamiliarResearch;
  rejects(checkDirection(job), /direction\.unfamiliarResearch/);
  const research = {
    domainBrief: 'Sailors need current wave height and observation time before leaving port.',
    primarySourcesChecked: ['Buoy station log', 'Marine observation manual'],
    conventionsLearned: ['Show wave height in metres.'],
    trapsAvoided: ['Do not present cached readings as live.'],
  };
  job.direction.unfamiliarResearch = research;
  assert.deepEqual(checkDirection(job).failures, []);
  for (const [field, value] of Object.entries(research)) {
    job.direction.unfamiliarResearch = { ...research, [field]: Array.isArray(value) ? value.slice(1) : '' };
    rejects(checkDirection(job), new RegExp('unfamiliarResearch\\.' + field));
  }
});

function reviewedJob(t, job) {
  assert.equal(job.scope, 'heavy');
  completeCreation(t, job);
  Object.assign(job.review, {
    ...critique(), reviewer: 'independent', cold390FirstChecked: true, firstThingSeen: 'Opening hours',
    purposeUnderstood: 'Plan a visit', nextActionObvious: 'Check the date',
    factsVerifiedAgainstSources: true, interactiveControlsVerified: true,
    visualConsistencyChecked: true, blindBenchmarkDone: true, looksMachineMade: false, verdict: 'pass',
  });
  return sealReview(job);
}

test('R-06 Lessons earn relevance, roughs face challenges and reviewers exercise controls', t => {
  const job = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  assert.deepEqual(checkReview(job).failures, []);
  for (const why of ['good practice', 'It is good practice']) {
    const bad = structuredClone(job);
    bad.direction.appliedLessons[0].whyItApplies = why;
    rejects(checkDirection(bad), /whyItApplies/);
  }
  for (const i of job.creation.roughs.keys()) {
    const bad = structuredClone(job);
    delete bad.creation.roughs[i].weakness;
    rejects(checkCreation(bad), /weakness/);
  }
  const unpruned = structuredClone(job);
  delete unpruned.creation.directionChallenge.whatWasRemoved;
  rejects(checkCreation(unpruned), /whatWasRemoved/);
  for (const field of ['interactiveControlsVerified', 'visualConsistencyChecked']) {
    for (const value of [false, undefined, 'true']) {
      const bad = structuredClone(job);
      bad.review[field] = value;
      rejects(checkReview(bad), new RegExp(field));
    }
  }
});

test('R-06 Copy lint identifies each second-generation tell independently', () => {
  for (const [text, rule] of [
    ['Priya', 'ai_default_cast'], ['Batch No. 047', 'fake_artisanal_specific'],
    ['Price on request', 'withheld_visitor_fact'], ['A · B · C', 'middot_stuffed_copy'],
  ]) {
    const result = lintCopy(text);
    assert.equal(result.ok, false, text);
    assert.ok(result.findings.some(f => f.rule === rule && f.severity === 'error'), text);
  }
  assert.equal(lintCopy('The dining room opens at noon.').ok, true);
});

test('Ledger integrity verifies every permanent regression in strict mode and rejects comment-only IDs', t => {
  const result = validateLedger(undefined, { strictTests: true });
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.deepEqual(result.warnings, []);
  assert.equal(result.count, 7);
  assert.deepEqual(result.entries.map(e => e.regressionTestId).sort(),
    Array.from({ length: 7 }, (_, i) => 'R-0' + (i + 1)));
  assert.ok(result.entries.every(e => e.independentVerification.verified === true));

  // Adversarial bypass check: a file containing only comments mentioning R-01..R-07 MUST FAIL strictTests
  const fakeRoot = makeTempDir(t, 'mira-ledger-comment-');
  mkdirSync(join(fakeRoot, '_tools', 'lib'), { recursive: true });
  mkdirSync(join(fakeRoot, 'cards'), { recursive: true });
  for (const rel of ['_tools/lib/gates.mjs', '_tools/lib/research-profiles.mjs', '_tools/lib/routing.cjs', '_tools/lib/render.mjs', '_tools/lib/verify.mjs', '_tools/lib/copy-tells.mjs', '_tools/lib/scrape-benchmark.mjs', '_tools/lib/reference-sources.mjs', 'cards/core.md', 'cards/14.md']) {
    writeFileSync(join(fakeRoot, rel), '// stub\n');
  }
  writeFileSync(join(fakeRoot, '_tools', 'regressions.test.mjs'), '// R-01 R-02 R-03 R-04 R-05 R-06 R-07\n');
  const spoofed = validateLedger(undefined, { repoRoot: fakeRoot, strictTests: true });
  assert.equal(spoofed.ok, false, 'Comment-only R-XX mentions must fail strict ledger check');
});

test('Adversarial bypasses closed: S1 ambiguous zero lessons, S2-S4 strict checks, S5 plain button placebo & self-review', async t => {
  // S1: Ambiguous brief returns 0 lessons until clarified
  const vague = buildPortableBrief({ brief: 'make my thing look cleaner' });
  assert.equal(vague.clarity.clear, false);
  assert.deepEqual(vague.lessonIds, [], 'Ambiguous brief must withhold all lessons until clarified');

  // S2: Light venue without placeCheck fails; heavy ecommerce without domainCheck fails
  const lightVenue = heavyJob();
  lightVenue.triage = 'light';
  delete lightVenue.direction.placeCheck;
  rejects(checkDirection(lightVenue), /Google Maps/);

  const heavyEcom = heavyJob();
  heavyEcom.industry = 'ecommerce';
  delete heavyEcom.direction.placeCheck;
  rejects(checkDirection(heavyEcom), /domainCheck/);

  // S3: Duplicate lessonId and boolean choice/rejected/test fail
  const dupLesson = heavyJob();
  dupLesson.direction.appliedLessons[1].lessonId = dupLesson.direction.appliedLessons[0].lessonId;
  rejects(checkDirection(dupLesson), /duplicated/);

  const boolLesson = heavyJob();
  boolLesson.direction.appliedLessons[0].choice = true;
  boolLesson.direction.appliedLessons[0].rejected = true;
  boolLesson.direction.appliedLessons[0].test = true;
  rejects(checkDirection(boolLesson), /concrete string/);

  // S4: Duplicate 4th rough skeleton fails
  const dupFourth = heavyJob();
  dupFourth.creation.roughs.push({ ...dupFourth.creation.roughs[0], name: 'D' });
  rejects(checkCreation(dupFourth), /distinct colour-stripped/);

  // S5: Reviewer "mira" rejected even when author omitted; blindBenchmarkDone required on heavy
  const noAuthorMira = heavyJob();
  delete noAuthorMira.creation.author;
  noAuthorMira.review.reviewer = 'mira';
  rejects(checkReview(noAuthorMira), /never approves her own work/i);

  const noBlind = heavyJob();
  noBlind.review.blindBenchmarkDone = false;
  rejects(checkReview(noBlind), /blindBenchmarkDone/i);

  // S5: Plain <button> with no-op handler caught as placebo_control in Chromium
  if (browser) {
    const dir = makeTempDir(t, 'mira-plain-btn-');
    const html = join(dir, 'index.html');
    writeFileSync(html, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test</title><style>body{margin:0;background:#fff;color:#111;font:16px/1.5 Georgia,serif}button{padding:12px 18px;min-height:44px;background:#111;color:#fff;border:0}button:focus-visible{outline:3px solid #111;outline-offset:2px}</style></head><body><main><h1>Settings</h1><button type="button" id="save">Save options</button></main><script>document.getElementById('save').onclick = () => {};</script></body></html>`);
    const res = await verifyTarget(html, { requireBrowser: true });
    assert.equal(res.ok, false, 'Dead plain Save options button must fail verifyTarget');
    assert.ok(res.browser.findings.some(f => f.rule === 'placebo_control'), 'Must report placebo_control for dead Save options button');
  }
});

test('R-07: Safeguard 8 rejects heavy jobs built without scraped niche leaders, visual references, UI libraries, or contemporary era check', () => {
  const good = heavyJob();
  assert.equal(checkDirection(good).ok, true, JSON.stringify(checkDirection(good).failures));

  const missingRefs = heavyJob();
  delete missingRefs.direction.modernReferences;
  const r1 = checkDirection(missingRefs);
  assert.equal(r1.ok, false);
  assert.ok(r1.failures.some(f => /Safeguard 8/.test(f)));

  const tooFewScraped = heavyJob();
  tooFewScraped.direction.modernReferences.scrapedLeaders.pop();
  assert.equal(checkDirection(tooFewScraped).ok, false);

  const missingEra = heavyJob();
  missingEra.direction.modernReferences.aestheticEraCheck = 'ok';
  assert.equal(checkDirection(missingEra).ok, false);
});

test('R-09 Receipts expire when delivered data changes', { skip: !browser }, async t => {
  const { target, draw, receipt } = webFixture(t);
  draw('3px solid black');
  const site = join(target, '..');
  const menu = join(site, 'menu.json');
  writeFileSync(menu, '{"price":12}');
  const job = reviewedJob(t, heavyJob());
  Object.assign(job.creation, { targetFiles: site, receiptPath: receipt });
  for (let i = 0; i < 2; i++) {
    writeReceipt(await verifyTarget(site, { requireBrowser: true }), receipt);
    if (i === 0) sealReview(job);
    assert.deepEqual(checkReview(job).failures, []);
  }
  writeFileSync(menu, '{"price":17}');
  const results = [verifyReceipt(receipt, site), checkReview(job)];
  assert.deepEqual(results.map(r => r.ok), [false, false]);
  rejects(results[0], /menu.json/);
  writeReceipt(await verifyTarget(site, { requireBrowser: true }), receipt);
  assert.ok(verifyReceipt(receipt, site).ok);
  rejects(checkReview(job), /review\.proof/);
  writeFileSync(menu, '{"price":12}');
  mkdirSync(join(site, 'dist'));
  writeFileSync(join(site, 'dist', 'data'), 'new');
  rejects(verifyReceipt(receipt, site), /dist\/data/);
});

test('R-10 Filters and inputs must change results beyond a toast', { skip: !browser }, async t => {
  const { target, receipt } = webFixture(t);
  const job = reviewedJob(t, heavyJob());
  Object.assign(job.creation, { targetFiles: target, receiptPath: receipt });
  job.review.keepSelectors = ['#apple', '#pear', '#menu'];
  const run = async wired => {
    writeFileSync(target, `<!doctype html><style>
      body{background:white;color:black;margin:16px}
      button,input{display:block;margin:12px;padding:16px;background:black;color:white;border:0}
      :focus-visible{outline:3px solid black;outline-offset:3px}
    </style><main><button onclick="notice.textContent='Filter applied';${wired ? 'pear.hidden=true' : ''}">Filter</button>
      <input type="search" aria-label="Search" ${wired ? 'oninput="apple.hidden=!!this.value"' : ''}>
      <div id="notice" role="status"></div><ul id="menu"><li id="apple">Apple</li><li id="pear">Pear</li></ul></main>`);
    return verifyTarget(target, { requireBrowser: true });
  };
  const bad = await run(false);
  writeReceipt(bad, receipt);
  const checks = bad.browser.interactiveChecks;
  assert.deepEqual([checks.checked, checks.failed, checkReview(job).ok], [16, 16, false]);
  assert.ok(bad.browser.findings.some(f => f.rule === 'placebo_control'));
  const good = await run(true);
  assert.deepEqual(good.browser.findings.filter(f => f.severity === 'error'), []);
  assert.equal(good.browser.interactiveChecks.passed, 16);
  writeReceipt(good, receipt);
  sealReview(job);
  assert.deepEqual(checkReview(job).failures, []);
});

test('Review rejects builder aliases', t => {
  const job = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  for (const reviewer of ['Mira v2', 'Mira AI', 'Mira (2)', 'the builder', 'mira-2', 'Mira reviewer', 'SELF reviewer', 'builder_03', 'same.agent.2']) {
    rejects(checkReview({ ...job, review: { ...job.review, reviewer } }), /cannot approve/);
  }
});

test('Creation catches a valid-looking token file changed after handoff', t => {
  const job = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  assert.deepEqual(checkCreation(job).failures, []);
  writeFileSync(job.creation.tokensCssPath, ':root{--primitive-ink:oklch(1 0 0);--semantic-text:var(--primitive-ink);--component-action:var(--semantic-text)}');
  rejects(checkCreation(job), /regenerate/i);
});

test('Generic direction and empty handoffs fail', t => {
  const job = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  const source = job.direction.modernReferences.scrapedLeaders[0];
  source.whatNotToCopy = 'a clean, modern look';
  job.direction.thesis = 'A modern, clean, premium look';
  rejects(checkDirection(job), /whatNotToCopy/);
  rejects(checkDirection(job), /thesis/i);
  source.whatNotToCopy = 'modern, clean, premium';
  rejects(checkDirection(job), /whatNotToCopy/);
  job.direction.thesis = 'modern, clean, premium';
  rejects(checkDirection(job), /thesis/i);
  writeFileSync(job.creation.designMdPath, '# Brand\n## Empty');
  rejects(checkCreation(job), /designMdPath/);
  writeFileSync(job.creation.designMdPath, 'x');
  rejects(checkCreation(job), /designMdPath/);
});

test('Cold review must precede the verdict and still match the submitted files and answers', t => {
  const job = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  assert.deepEqual(checkReview(job).failures, []);
  for (const [key, value] of [
    ['proof', null], ['reviewer', 'Different critic'], ['firstThingSeen', 'Revised after seeing desktop'],
    ['completedAt', '2020-01-01T00:00:00Z'],
  ]) {
    rejects(checkReview({ ...job, review: { ...job.review, [key]: value } }), /review\.(proof|completedAt)/);
  }
  assert.throws(() => captureReviewProof(job), /before the verdict/);
  const tampered = structuredClone(job);
  tampered.review.proof.recordedAt = '2019-01-01T00:00:00Z';
  rejects(checkReview(tampered), /review\.proof/);
  const replacement = artifacts(t);
  writeFileSync(replacement.designMdPath, '# Redesign\n## Direction\nDifferent layout\n## Colors\nBlue');
  job.creation.designMdPath = replacement.designMdPath;
  rejects(checkReview(job), /review\.proof/);
});

test('Approval needs distinct rough captures, explicit bans and concrete review observations', t => {
  const job = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  const c = job.creation;
  const bad = structuredClone(job);
  bad.creation.roughs[1].skeletonPath = c.roughs[0].skeletonPath;
  rejects(checkCreation(bad), /skeletonPath/);
  delete c.slopFlags.empty_status_pills;
  rejects(checkCreation(job), /empty_status_pills/);
  for (const field of ['surface', 'tokens', 'loading', 'empty', 'error', 'retry', 'done']) {
    const edited = structuredClone(job);
    if (edited.review.observations) delete edited.review.observations[field];
    rejects(checkReview(edited), /observations/);
  }
  job.scope = 'tweak';
  rejects(checkReview(job), /observations.scope/);
});

test('R-11 Review rejects self approval and unresolved blockers', t => {
  const job = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  job.creation.author = 'Build Agent';
  sealReview(job);
  for (const reviewer of [' Self ', 'builder', 'same-agent', 'same_agent', 'build agent', 'Mira', {}]) {
    rejects(checkReview({ ...job, review: { ...job.review, reviewer } }), /reviewer/i);
  }
  for (const severity of ['blocker', ' BLOCKING ', 'Critical', 'fail']) {
    job.review.findings = [{ ...critique().findings[0], severity, resolved: false }];
    rejects(checkReview(job), /unresolved/i);
    job.review.findings[0].resolved = true;
    assert.deepEqual(checkReview(job).failures, []);
  }
  job.review.findings = [{ severity: 'urgent', resolved: true }];
  rejects(checkReview(job), /severity/);
});

test('R-12 Review requires all six evidence pillars even with a live receipt', { skip: !browser }, async t => {
  const { target, receipt, draw } = webFixture(t);
  draw('3px solid black');
  const job = reviewedJob(t, heavyJob());
  Object.assign(job.creation, { targetFiles: target, receiptPath: receipt });
  await captureScreens(target, job.creation.screenshots);
  writeReceipt(await verifyTarget(target, { requireBrowser: true }), receipt);
  sealReview(job);
  assert.deepEqual(checkReview(job).failures, []);
  for (const field of ['screenshots', 'designMdPath', 'tokensCssPath', 'tokensJsonPath']) {
    const bad = structuredClone(job);
    delete bad.creation[field];
    rejects(checkCreation(bad), new RegExp(field));
    assert.equal(checkReview(bad).ok, false);
  }
  for (const field of ['zoom', 'keyboardChecked', 'findings', 'keepSelectors', 'independentContext']) {
    const bad = structuredClone(job);
    delete bad.review[field];
    rejects(checkReview(bad), new RegExp(field));
  }
  for (const value of [[], ['#hours'], ['#hours', '#hours', '#open'], ['hours', 'open', 'main'], ['#visit', '#hours', '#missing']]) {
    rejects(checkReview({ ...job, review: { ...job.review, keepSelectors: value } }), /keepSelectors/);
  }
  const r = job.review;
  r.findings = [{ severity: 'pass' }];
  rejects(checkReview(job), /observation/i);
  for (const key of Object.keys(r.zoom)) {
    rejects(checkReview({ ...job, review: { ...r, zoom: { ...r.zoom, [key]: 'true' } } }), /zoom/);
  }
  job.creation.screenshots.light['390-first'] = target;
  rejects(checkCreation(job), /390-first/);
  writeFileSync(job.creation.tokensJsonPath, '{}');
  rejects(checkCreation(job), /tokensJsonPath/);
});

test('R-14 Research requires distinct evidence, boolean checks and unknown domain research', () => {
  const cases = [
    j => { j.direction.modernReferences.scrapedLeaders[1].url = 'https://LEADER-1.example.test/#intro'; },
    j => { j.direction.sources[1].url = 'https://EXAMPLE.test/report/?utm_source=test#copy'; },
    j => { j.direction.placeCheck.mapsChecked = 'false'; },
    j => { j.direction.placeCheck.currentTenantConfirmed = 'true'; },
    j => { j.industry = 'marine'; },
    j => { j.industry = 'marine'; j.triage = 'light'; },
    j => { j.direction.modernReferences.visualReferences[1] = j.direction.modernReferences.visualReferences[0]; },
  ];
  const results = cases.map(change => {
    const job = heavyJob();
    change(job);
    return checkDirection(job).ok;
  });
  assert.deepEqual(results, cases.map(() => false));
  const job = heavyJob();
  job.direction.sources[1].url = 'https://example.test/report?edition=second';
  assert.deepEqual(checkDirection(job).failures, []);
});

test('R-21 Malformed entries produce indexed validation failures', t => {
  const good = reviewedJob(t, heavyJob('Design an iOS app for restaurant guests checking opening hours'));
  for (const [stage, key, check] of [
    ['direction', 'competitors', checkDirection],
    ['creation', 'roughs', checkCreation],
    ['review', 'findings', checkReview],
    ['review', 'promotedPreferences', checkReview],
  ]) {
    for (const value of [null, [], false]) {
      const job = structuredClone(good);
      job[stage][key][0] = value;
      rejects(check(job), new RegExp(key + '\\[0\\]'));
    }
  }
  good.direction.competitors[0].name = 7;
  rejects(checkDirection(good), /competitors\[0\]/);
});

test('R-23 init-job adds no lessons to a vague request, the same stop as brief', () => {
  const vague = 'make my thing look cleaner';
  assert.equal(buildPortableBrief({ brief: vague }).lessonIds.length, 0);
  assert.equal(createJobTemplate({ brief: vague }).direction.appliedLessons.length, 0);
  assert.ok(createJobTemplate({ brief: venue }).direction.appliedLessons.length > 0);
});

test('R-24 A platform or deliverable never hides the checks its subject needs', () => {
  const logo = createJobTemplate({ brief: 'Design a logo for a new bakery brand' });
  assert.equal(logo.industry, 'brand');
  assert.equal(logo.creation.isNewBrand, true);
  const site = createJobTemplate({ brief: 'Design a website and logo for a new bakery' });
  assert.equal(site.industry, 'hospitality');
  assert.equal(site.creation.isNewBrand, true);
  assert.equal(createJobTemplate({ brief: 'Redesign the bakery website and keep our logo' }).creation.isNewBrand, false);

  const bank = createJobTemplate({ brief: 'Design an iOS banking app for students' });
  assert.equal(bank.industry, 'mobile-ios');
  assert.ok(Object.keys(bank.direction.domainCheck).length > 0);
  assert.ok(checkDirection(bank).failures.some(f => /for "finance"/.test(f)));
  const plain = createJobTemplate({ brief: 'Design an iOS habit tracker on a tight budget' });
  assert.ok(!checkDirection(plain).failures.some(f => /for "finance"/.test(f)));

  assert.ok(createJobTemplate({ brief: 'Design a new online store for handmade candles' }).direction.domainCheck);
  const refresh = createJobTemplate({ brief: 'Refresh the visual polish of our restaurant website' });
  assert.equal(refresh.scope, 'light');
  assert.ok(refresh.direction.placeCheck);
});

test('R-25 A platform label keeps the editorial checks, unless another subject leads', () => {
  const ed = brief => checkDirection(createJobTemplate({ brief })).failures.some(f => /for "editorial"/.test(f));
  assert.ok(ed('Design a bird field guide'));
  assert.ok(ed('Design an iOS bird field guide'));
  assert.ok(ed('Design a 3D web globe about lunar geology'));
  assert.ok(!ed('Design an iOS banking app with a portfolio screen'));
  assert.ok(!ed('Design an iOS habit tracker'));
});

test('R-26 init-job adds no lessons to an empty request', () => {
  for (const brief of ['', '   ', undefined]) {
    assert.equal(createJobTemplate({ brief }).direction.appliedLessons.length, 0);
  }
});

test('R-27 Redesigning our own logo is new logo work, keeping it is not', () => {
  const isNew = brief => createJobTemplate({ brief }).creation.isNewBrand;
  for (const yes of [
    'Design a website and redesign our logo for a bakery',
    'Redesign our bakery website and replace the current logo',
    'Design a bakery website while refreshing our old logo',
    'Design a bakery website, redesign our existing bakery logo',
    'Redesign our bakery website and redraw our tired old logo',
    'Design a bakery website, including a redesign of our logo',
    'Design a bakery website with no stock photos, and redesign our logo',
  ]) assert.equal(isNew(yes), true, yes);
  for (const no of [
    'Redesign the bakery website and keep our logo',
    'Redesign our bakery website using our logo',
    "Redesign the bakery website but don't redesign our logo",
    'Redesign the bakery website without changing our logo',
    'Design a bakery website, no redesign of our logo',
    'Design a bakery website, change our logo placement only, keeping the artwork unchanged',
    'Redesign our bakery website and update our logo size',
    "Design a bakery website, update our logo's placement only",
    'Design a bakery website, update our logo alt text',
    'Design a bakery website, change our logo alignment only',
    "Design a bakery website, refresh our logo's spacing",
    'Redesign our bakery website keeping our logo',
    'Redesign our bakery website, we do not want to replace our logo',
    'Design a bakery website without having to redesign our logo',
    'Design a bakery website without any redesign of our logo',
    'Design a bakery website. We do not want a redesign of our logo.',
    "Design a bakery website. You shouldn't redraw our logo.",
    'Design a bakery website instead of redesigning our logo',
  ]) assert.equal(isNew(no), false, no);
});
