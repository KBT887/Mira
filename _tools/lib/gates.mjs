/**
 * Executable quality gates for Mira's 3-stage pipeline:
 *   02_direction -> checkDirection(job)
 *   03_create    -> checkCreation(job)
 *   04_review    -> checkReview(job)
 *
 * A failed gate blocks progression — Mira cannot skip research, pass stock photos
 * off as real place evidence, repeat the same skeleton, or approve her own work.
 */
import { loadAllEvidence } from './evidence.mjs';

const PLACE_INDUSTRIES = new Set(['place', 'hospitality', 'retail']);
const TOOL_INDUSTRIES = new Set(['trade', 'mobile-ios', 'mobile-android', 'mobile', 'saas']);

const NON_NEGOTIABLE_BANNED_FLAGS = [
  'tracked_caps_eyebrows',
  'decorative_section_numbers',
  'empty_status_pills',
  'pulsing_dots',
  'default_card_grid',
  'purple_gradient_slop',
  'gratuitous_glass_glow',
  'flat_block_giant_head_thin_list',
  'unmotivated_colors_or_props',
  'code_jargon_on_screen',
];

function validLessonIdSet(evidenceDir) {
  const { videos } = loadAllEvidence(evidenceDir);
  const ids = new Set();
  for (const v of videos) {
    if (v.basis === 'excluded') continue;
    for (let i = 0; i < (v.lessons || []).length; i++) {
      ids.add(`${v.id}#${i + 1}`);
    }
  }
  return ids;
}

export function checkDirection(job, { evidenceDir } = {}) {
  const failures = [];
  const warnings = [];

  if (!job || typeof job !== 'object') {
    return { ok: false, stage: 'direction', failures: ['Job must be a valid JSON object'], warnings };
  }

  const d = job.direction || {};
  const industry = String(job.industry || d.industry || '').toLowerCase();

  // 1. Understand & diagnose
  if (!d.peopleProblem || String(d.peopleProblem).trim().length < 20) {
    failures.push('Missing concrete peopleProblem statement (>=20 chars) explaining who struggles and what fails today.');
  }
  if (!d.nextDecision || String(d.nextDecision).trim().length < 10) {
    failures.push('Missing nextDecision specifying the primary action screen one must make obvious.');
  }

  // 2. Primary sources & evidence
  const sources = Array.isArray(d.sources) ? d.sources : [];
  if (sources.length < 2) {
    failures.push('At least 2 dated primary sources are required in direction.sources.');
  }
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    if (!s.url && !s.file) failures.push(`direction.sources[${i}] missing url or file link.`);
    if (!s.observedAt) failures.push(`direction.sources[${i}] missing observedAt date.`);
    if (!s.observation || String(s.observation).trim().length < 10) {
      failures.push(`direction.sources[${i}] missing concrete observation.`);
    }
    if (!['given', 'verified', 'assumed'].includes(s.status)) {
      failures.push(`direction.sources[${i}] status must be "given", "verified", or "assumed".`);
    }
  }

  // 3. Industry-specific mandatory due diligence
  if (PLACE_INDUSTRIES.has(industry)) {
    const p = d.placeCheck || {};
    if (!p.mapsChecked) failures.push('Place-based brief requires Google Maps verification (placeCheck.mapsChecked = true).');
    if (!p.satelliteChecked) failures.push('Place-based brief requires satellite context check (placeCheck.satelliteChecked = true).');
    if (!p.streetViewDate || !p.currentTenantConfirmed) {
      failures.push('Place-based brief requires Street View capture date and current-tenant verification (reject stale pre-renovation views).');
    }
    if (p.stockUsedAsPlaceProof === true) {
      failures.push('Stock or AI imagery may NEVER be used as proof of a real storefront, entrance, or interior.');
    }
    if (!p.entranceObserved && !p.entranceGapDisclosed) {
      failures.push('Place-based brief must verify the actual entrance OR explicitly disclose the missing entrance photo gap.');
    }
    if (!p.interiorObserved && !p.interiorGapDisclosed) {
      failures.push('Place-based brief must verify the real interior/atmosphere OR explicitly disclose the gap.');
    }
    if (!p.offeringsAndHoursVerified && !p.conflictDisclosed) {
      failures.push('Place-based brief must verify real offerings, prices, and hours against primary owner sources (or disclose conflicts).');
    }
  }

  if (TOOL_INDUSTRIES.has(industry)) {
    const t = d.toolCheck || {};
    const complaints = Array.isArray(t.realComplaints) ? t.realComplaints : [];
    if (complaints.length < 1) {
      failures.push('Tool/app brief requires at least 1 sourced real user complaint (App Store/Play/community link + observation).');
    }
    if (!t.interruptionRecoveryPlan || String(t.interruptionRecoveryPlan).trim().length < 15) {
      failures.push('Tool/app brief requires an explicit interruption/offline/retry recovery plan.');
    }
    if (t.unverifiedAutomationPromised === true) {
      failures.push('Unsupported automation (auto-charge, silent sync, background SMS) cannot be promised without verified capability.');
    }
  }

  // 4. Competitor bar
  const competitors = Array.isArray(d.competitors) ? d.competitors : [];
  if (competitors.length < 3) {
    failures.push('At least 3 real-world competitors must be benchmarked in direction.competitors (5 recommended).');
  } else if (competitors.length < 5) {
    warnings.push(`Only ${competitors.length} competitors benchmarked; 5 real competitors is the standard bar.`);
  }
  for (let i = 0; i < competitors.length; i++) {
    const c = competitors[i];
    if (!c.name || !c.barObserved || !c.gapToBeat) {
      failures.push(`direction.competitors[${i}] must specify name, barObserved, and gapToBeat.`);
    }
  }

  // 5. Graphic thesis (Swap Test) & color-from-world
  if (!d.thesis || String(d.thesis).trim().length < 20) {
    failures.push('Missing 1-sentence Swap-Test graphic thesis in direction.thesis.');
  }
  if (d.swapTestPassed !== true) {
    failures.push('Graphic thesis must pass the Swap Test (direction.swapTestPassed = true: false if a competitor name is swapped in).');
  }
  if (!d.paletteOrigin || String(d.paletteOrigin).trim().length < 12) {
    failures.push('Missing direction.paletteOrigin explaining how colors derive from the real place/materials/photography.');
  }

  // 6. Verified master lessons applied with traceable IDs
  const applied = Array.isArray(d.appliedLessons) ? d.appliedLessons : [];
  if (applied.length < 3) {
    failures.push('At least 3 verified master lessons from 01_evidence/ must be applied in direction.appliedLessons.');
  } else {
    const validIds = validLessonIdSet(evidenceDir);
    for (let i = 0; i < applied.length; i++) {
      const a = applied[i];
      if (!validIds.has(a.lessonId)) {
        failures.push(`direction.appliedLessons[${i}].lessonId "${a.lessonId}" is not an active verified lesson in 01_evidence/.`);
      }
      if (!a.choice || !a.rejected || !a.test) {
        failures.push(`direction.appliedLessons[${i}] must record choice, rejected alternative, and observable test.`);
      }
    }
  }

  return { ok: failures.length === 0, stage: 'direction', failures, warnings };
}

export function checkCreation(job, { evidenceDir } = {}) {
  const dirResult = checkDirection(job, { evidenceDir });
  const failures = [];
  const warnings = [...dirResult.warnings];

  if (!dirResult.ok) {
    failures.push(`Direction gate must pass before creation (${dirResult.failures.length} direction failure(s)).`);
  }

  const c = job?.creation || {};

  // 1. Logo gate for new brands
  if (c.isNewBrand) {
    const lg = c.logo || {};
    if (!lg.monochrome16pxChecked || !lg.monochrome32pxChecked) {
      failures.push('New brand requires pure 1-color black mark verification at 16px and 32px.');
    }
    if (!Array.isArray(lg.scenariosTested) || lg.scenariosTested.length < 3) {
      failures.push('New brand logo must be tested across at least 3 scenarios (e.g. dark, light, phone, physical object).');
    }
    if (c.domainChecked !== true) {
      failures.push('New brand requires live domain availability check (.com/.ca/.org/.app) before naming.');
    }
  }

  // 2. Three distinct rough directions + grey skeleton test
  const roughs = Array.isArray(c.roughs) ? c.roughs : [];
  if (roughs.length < 3) {
    failures.push('Creation requires 3 distinct rough first-screen directions built in separate contexts.');
  } else {
    const skeletons = new Set(roughs.map((r) => String(r.skeleton || '').trim().toLowerCase()).filter(Boolean));
    if (skeletons.size < 3) {
      failures.push('All 3 rough directions must have distinct colour-stripped structural skeletons (redraw any duplicates).');
    }
    if (roughs.some((r) => r.greySkeletonChecked !== true)) {
      failures.push('Every rough direction must complete the colour-stripped grey skeleton comparison.');
    }
  }

  // 3. Viewports designed separately & zero overflow
  const vp = c.viewports || {};
  for (const w of ['320', '390', '1440']) {
    if (!vp[w] || vp[w].checked !== true) {
      failures.push(`Viewport ${w}px must be explicitly designed and verified.`);
    } else if (vp[w].horizontalOverflowPx > 0) {
      failures.push(`Viewport ${w}px has horizontal overflow (${vp[w].horizontalOverflowPx}px > 0).`);
    }
  }

  // 4. Measured contrast (never rounded up)
  const contrast = c.contrast || {};
  if (typeof contrast.minTextRatio !== 'number' || contrast.minTextRatio < 4.5) {
    failures.push(`Minimum body/small text contrast must be >= 4.5:1 (got ${contrast.minTextRatio}).`);
  }
  if (typeof contrast.minUiRatio !== 'number' || contrast.minUiRatio < 3.0) {
    failures.push(`Minimum large-text/UI control contrast must be >= 3.0:1 (got ${contrast.minUiRatio}).`);
  }

  // 5. Typography & interactive states
  if (!c.typography || !Array.isArray(c.typography.families) || c.typography.families.length < 1 || c.typography.families.length > 3) {
    failures.push('Typography must specify 1-3 deliberate font families with clear functional roles.');
  }
  const states = c.interactiveStates || {};
  for (const st of ['hover', 'focus', 'loading', 'empty', 'error', 'done']) {
    if (states[st] !== true) {
      failures.push(`Interactive state "${st}" must be implemented and verified.`);
    }
  }
  if (c.reducedMotionChecked !== true) {
    failures.push('prefers-reduced-motion behavior must be explicitly tested.');
  }

  // 6. Non-negotiable slop bans
  const flags = c.slopFlags || {};
  for (const ban of NON_NEGOTIABLE_BANNED_FLAGS) {
    if (flags[ban] === true) {
      failures.push(`Triggered non-negotiable slop ban: ${ban} — restart direction, do not patch.`);
    }
  }

  return { ok: failures.length === 0, stage: 'creation', failures, warnings };
}

export function checkReview(job, { evidenceDir } = {}) {
  const createResult = checkCreation(job, { evidenceDir });
  const failures = [];
  const warnings = [...createResult.warnings];

  if (!createResult.ok) {
    failures.push(`Creation gate must pass before review completion (${createResult.failures.length} creation failure(s)).`);
  }

  const r = job?.review || {};
  const author = String(job?.creation?.author || '').trim().toLowerCase();
  const reviewer = String(r.reviewer || '').trim().toLowerCase();

  // 1. Strict independence: Mira never approves her own work
  if (!reviewer) {
    failures.push('Missing review.reviewer identifier.');
  } else if (author && reviewer === author) {
    failures.push(`Reviewer ("${reviewer}") cannot be the same author ("${author}"). Mira never approves her own work.`);
  }

  // 2. Cold 390-first task inspection
  if (r.cold390FirstChecked !== true) {
    failures.push('Independent reviewer must inspect 390-first.png cold before seeing desktop screens or notes.');
  }
  if (!r.firstThingSeen || !r.purposeUnderstood || !r.nextActionObvious) {
    failures.push('Cold inspection must record firstThingSeen, purposeUnderstood, and nextActionObvious.');
  }

  // 3. Factual & blind comparison checks
  if (r.factsVerifiedAgainstSources !== true) {
    failures.push('Every visible fact, price, hour, address, and image must be independently verified against primary sources.');
  }
  if (r.blindBenchmarkDone !== true) {
    warnings.push('Blind comparison beside real published sites not recorded yet.');
  }
  if (r.looksMachineMade === true) {
    failures.push('Blind reviewer flagged design as machine-made/AI-slop — must restart at 03_create Step 2.');
  }

  // 4. Zero unresolved critical/blocking findings
  const openBlockers = (Array.isArray(r.findings) ? r.findings : []).filter(
    (f) => ['critical', 'blocking', 'fail'].includes(String(f.severity || '').toLowerCase()) && f.resolved !== true
  );
  if (openBlockers.length > 0) {
    failures.push(`${openBlockers.length} unresolved critical/blocking review finding(s) remain.`);
  }

  // 5. Preference promotion guard: ONLY explicit owner verdict can promote a taste rule
  const promotions = Array.isArray(r.promotedPreferences) ? r.promotedPreferences : [];
  for (let i = 0; i < promotions.length; i++) {
    const actor = String(promotions[i].by || '').toLowerCase();
    if (actor !== 'owner' && actor !== 'kelvin') {
      failures.push(`review.promotedPreferences[${i}] rejected: only explicit owner verdict (by: "owner") can promote a taste preference.`);
    }
  }

  // 6. Verdict parity
  if (r.verdict !== 'pass') {
    failures.push(`Review verdict is "${r.verdict || 'missing'}" (must be "pass" to present as ready).`);
  }

  return { ok: failures.length === 0, stage: 'review', failures, warnings };
}
