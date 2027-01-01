/**
 * Executable quality gates for Mira's 3-stage pipeline:
 *   02_direction -> checkDirection(job)
 *   03_create    -> checkCreation(job)
 *   04_review    -> checkReview(job)
 *
 * A failed gate blocks progression — Mira cannot skip research, pass stock photos
 * off as real place evidence, repeat the same skeleton, or approve her own work.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadAllEvidence } from './evidence.mjs';
import { screenshot } from './compare.mjs';
import { verifyReceipt, sha256Buffer as hash } from './verify.mjs';
import { getRequiredResearchFields, getResearchProfile, DOMAIN_CHECK_INDUSTRIES } from './research-profiles.mjs';
import { inspectRasterImage, verifyPrintReceipt } from './print-verify.mjs';
import { DIRECTORS, domainsFor, requestedOutputs } from './routing.cjs';
import { canonicalModelFamily, checkTally, DIRECTORS_DIR, directorIssues, needsTally, normId, resolveScope } from './director.mjs';
import { needsConcepts, needsNewMark, validateConceptIntake } from './concepts.mjs';
import { checkFinalGate } from './final-gate.mjs';
import { hasPopulatedDirections } from './divergence.mjs';
import { matchesHandoff } from './tokens.mjs';
import { checkPolish } from './craft-polish.mjs';

const PLACE_INDUSTRIES = new Set(['place', 'hospitality', 'retail']);
const TOOL_INDUSTRIES = new Set(['trade', 'mobile-ios', 'mobile-android', 'mobile', 'saas']);
const VALID_TRIAGES = new Set(['heavy', 'light', 'tweak']);
const NON_WEB_INDUSTRIES = new Set(['mobile-ios', 'mobile-android', 'mobile', 'brand']);

const UNDERSTANDING_FIELDS = [
  'whatIsCreated',
  'audience',
  'currentProblem',
  'targetOutcome',
  'missingInfo',
  'successCriteria',
];

const GENERIC_WHY_PATTERNS = [
  /^(it'?s\s+)?(a\s+)?good\s+(practice|rule|idea|principle)\.?$/i,
  /^always\s+(useful|good|helpful|applies|important|relevant)\.?$/i,
  /^(a\s+)?(standard|general|common|basic|best)\s+(rule|practice|guideline|principle)\.?$/i,
  /^applies\s+to\s+(all|every|most)\s+(designs?|sites?|apps?|projects?|pages?)\.?$/i,
  /^(just\s+)?(best\s+practice|good\s+design|makes?\s+it\s+better|improves?\s+(the\s+)?(ux|ui|design))\.?$/i,
];

export const NON_NEGOTIABLE_BANNED_FLAGS = [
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

function evidenceKey(source) {
  const url = typeof source === 'string' ? source : source?.url;
  if (typeof url === 'string' && url.trim()) {
    try {
      const u = new URL(url);
      if (!['http:', 'https:'].includes(u.protocol)) return '';
      for (const key of [...u.searchParams.keys()]) {
        if (/^(utm_|gclid$|fbclid$)/i.test(key)) u.searchParams.delete(key);
      }
      u.searchParams.sort();
      return u.host.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + u.search;
    } catch {
      return typeof source === 'string' ? source.trim().toLowerCase() : '';
    }
  }
  return typeof source?.file === 'string' && source.file.trim() ? path.resolve(source.file.trim()) : '';
}

function checkedEntries(items, field, failures) {
  if (!Array.isArray(items)) return [];
  return items.map((entry, i) => {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) return entry;
    failures.push(`${field}[${i}] must be an object.`);
    return {};
  });
}

function validateSources(sources, minRequired, failures) {
  const distinct = new Set(sources.filter(s => s?.status !== 'assumed').map(evidenceKey).filter(Boolean));
  if (distinct.size < minRequired) {
    failures.push(`At least ${minRequired} distinct dated primary source${minRequired === 1 ? ' is' : 's are'} required in direction.sources.`);
  }
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    if (!s || typeof s !== 'object') {
      failures.push(`direction.sources[${i}] must be an object.`);
      continue;
    }
    if (!evidenceKey(s)) failures.push(`direction.sources[${i}] missing url or file link.`);
    if (!s.observedAt) failures.push(`direction.sources[${i}] missing observedAt date.`);
    if (!s.observation || String(s.observation).trim().length < 10) {
      failures.push(`direction.sources[${i}] missing concrete observation.`);
    }
    if (!['given', 'verified', 'assumed'].includes(s.status)) {
      failures.push(`direction.sources[${i}] status must be "given", "verified", or "assumed".`);
    }
  }
}

function isGenericWhy(text) {
  const cleaned = String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (GENERIC_WHY_PATTERNS.some((re) => re.test(cleaned))) return true;
  if (cleaned.length < 35 && /\b(good practice|always useful|standard rule|best practice|general rule|makes it better)\b/i.test(cleaned)) {
    return true;
  }
  return false;
}

function validateUnderstanding(u, failures) {
  if (!u || typeof u !== 'object' || Array.isArray(u)) {
    failures.push('Safeguard 1: Missing direction.understanding object (all 6 fields required on heavy and light jobs before designing).');
    return;
  }
  for (const key of UNDERSTANDING_FIELDS) {
    const val = u[key];
    if (key === 'missingInfo') {
      const okStr = typeof val === 'string' && val.trim().length >= 8;
      const okArr = Array.isArray(val)
        && val.length >= 1
        && val.every((item) => typeof item === 'string' && item.trim().length >= 4)
        && val.join(' ').trim().length >= 8;
      if (!okStr && !okArr) {
        failures.push('Safeguard 1: direction.understanding.missingInfo must be a concrete string (>=8 chars, e.g. "none — all verified") or non-empty list of missing facts.');
      }
      continue;
    }
    if (typeof val !== 'string' || val.trim().length < 8) {
      failures.push(`Safeguard 1: direction.understanding.${key} must be a concrete non-empty string (>=8 chars).`);
    }
  }
}

function validateUnfamiliarResearch(u, failures) {
  if (!u || typeof u !== 'object' || Array.isArray(u)) {
    failures.push('Safeguard 2: Unfamiliar industry requires direction.unfamiliarResearch (domainBrief, primarySourcesChecked >=2, conventionsLearned >=1, trapsAvoided >=1).');
    return;
  }
  if (typeof u.domainBrief !== 'string' || u.domainBrief.trim().length < 20) {
    failures.push('Safeguard 2: direction.unfamiliarResearch.domainBrief must concretely describe the domain (>=20 chars).');
  }
  const sourcesChecked = Array.isArray(u.primarySourcesChecked)
    ? u.primarySourcesChecked.filter((s) => (typeof s === 'string' ? s.trim().length >= 6 : Boolean(s && typeof s === 'object' && Object.keys(s).length > 0)))
    : [];
  if (new Set(sourcesChecked.map(evidenceKey).filter(Boolean)).size < 2) {
    failures.push('Safeguard 2: direction.unfamiliarResearch.primarySourcesChecked requires at least 2 concrete primary sources.');
  }
  const conventions = Array.isArray(u.conventionsLearned)
    ? u.conventionsLearned.filter((c) => typeof c === 'string' && c.trim().length >= 8)
    : [];
  if (conventions.length < 1) {
    failures.push('Safeguard 2: direction.unfamiliarResearch.conventionsLearned requires at least 1 concrete domain convention (>=8 chars).');
  }
  const traps = Array.isArray(u.trapsAvoided)
    ? u.trapsAvoided.filter((t) => typeof t === 'string' && t.trim().length >= 8)
    : [];
  if (traps.length < 1) {
    failures.push('Safeguard 2: direction.unfamiliarResearch.trapsAvoided requires at least 1 concrete trap/wrong-default avoided (>=8 chars).');
  }
}

function validateDomainCheck(industry, dc, failures) {
  const requiredKeys = getRequiredResearchFields(industry);
  if (!dc || typeof dc !== 'object' || Array.isArray(dc)) {
    failures.push(`Safeguard 2: Industry "${industry}" requires direction.domainCheck covering: ${requiredKeys.join(', ')}.`);
    return;
  }
  for (const key of requiredKeys) {
    const val = dc[key];
    const ok = (typeof val === 'string' && val.trim().length >= 8)
      || (Array.isArray(val) && val.length >= 1 && val.every((x) => (typeof x === 'string' ? x.trim().length >= 4 : Boolean(x))))
      || val === true;
    if (!ok) {
      failures.push(`Safeguard 2: direction.domainCheck.${key} is required for "${industry}" (concrete finding >=8 chars, non-empty list, or true).`);
    }
  }
}

function validateAppliedLessons(applied, minRequired, evidenceDir, failures) {
  if (applied.length < minRequired) {
    failures.push(`At least ${minRequired} verified master lesson${minRequired === 1 ? '' : 's'} from 01_evidence/ must be applied in direction.appliedLessons.`);
    return;
  }
  const validIds = validLessonIdSet(evidenceDir);
  const seenLessonIds = new Set();
  for (let i = 0; i < applied.length; i++) {
    const a = applied[i];
    if (!a || typeof a !== 'object') {
      failures.push(`direction.appliedLessons[${i}] must be an object.`);
      continue;
    }
    if (!validIds.has(a.lessonId)) {
      failures.push(`direction.appliedLessons[${i}].lessonId "${a.lessonId}" is not an active verified lesson in 01_evidence/.`);
    } else if (seenLessonIds.has(a.lessonId)) {
      failures.push(`Safeguard 3: direction.appliedLessons[${i}].lessonId "${a.lessonId}" is duplicated; each applied lesson must be distinct.`);
    } else {
      seenLessonIds.add(a.lessonId);
    }
    const choiceStr = typeof a.choice === 'string' ? a.choice.trim() : '';
    const rejectedStr = typeof a.rejected === 'string' ? a.rejected.trim() : '';
    const testStr = typeof a.test === 'string' ? a.test.trim() : '';
    if (choiceStr.length < 3 || rejectedStr.length < 3 || testStr.length < 3) {
      failures.push(`direction.appliedLessons[${i}] must record concrete string choice, rejected alternative, and observable test (not booleans or empty values).`);
    }
    const why = typeof a.whyItApplies === 'string' ? a.whyItApplies.trim() : '';
    if (why.length < 15) {
      failures.push(`Safeguard 3: direction.appliedLessons[${i}].whyItApplies must concretely explain why this lesson applies to this brief (>=15 chars).`);
    } else if (choiceStr && why.toLowerCase() === choiceStr.toLowerCase()) {
      failures.push(`Safeguard 3: direction.appliedLessons[${i}].whyItApplies must be distinct from choice.`);
    } else if (isGenericWhy(why)) {
      failures.push(`Safeguard 3: direction.appliedLessons[${i}].whyItApplies cannot be generic boilerplate ("good practice", "always useful", "standard rule").`);
    }
  }
}

export function specificText(value, min) {
  return typeof value === 'string' && value.trim().length >= min &&
    /\p{L}/u.test(value.replace(/\b(modern|clean|minimal|premium|sleek|beautiful|bold|elegant|professional|and|a|the|an|look|feel|design|style|layout|site|website|page|ui|app|with|for|to|use|avoid|do|not|copy)\b/gi, ''));
}

function validateModernReferences(mr, failures, workflowVersion) {
  if (!mr || typeof mr !== 'object' || Array.isArray(mr)) {
    failures.push('Safeguard 8: Heavy work requires direction.modernReferences (scrapedLeaders >=2, visualReferences >=2, uiLibraries >=1, aestheticEraCheck).');
    return;
  }
  const scraped = Array.isArray(mr.scrapedLeaders) ? mr.scrapedLeaders : [];
  if (new Set(scraped.map(s => evidenceKey({ url: s?.url })).filter(Boolean)).size < 2) {
    failures.push('Safeguard 8: direction.modernReferences.scrapedLeaders requires >=2 distinct live benchmarked niche leaders.');
  }
  for (let i = 0; i < scraped.length; i++) {
    const s = scraped[i] || {};
    if (!evidenceKey({ url: s.url })) failures.push(`Safeguard 8: scrapedLeaders[${i}].url is required.`);
    if (!s.typographyObserved || String(s.typographyObserved).trim().length < 8) failures.push(`Safeguard 8: scrapedLeaders[${i}].typographyObserved is required.`);
    if (!s.whyItWorks || String(s.whyItWorks).trim().length < 12) failures.push(`Safeguard 8: scrapedLeaders[${i}].whyItWorks must explain why the site works (>=12 chars).`);
    if (!specificText(s.whatNotToCopy, 8)) failures.push(`Safeguard 8: scrapedLeaders[${i}].whatNotToCopy must state what not to copy.`);
  }
  const visuals = Array.isArray(mr.visualReferences) ? mr.visualReferences : [];
  if (new Set(visuals.map(v => String(v?.source).trim().toLowerCase() + ':' + evidenceKey(v?.titleOrQuery))).size < 2) {
    failures.push('Safeguard 8: direction.modernReferences.visualReferences requires >=2 inspected visual references (local design library, Mobbin MCP, modern galleries, or open-ui recordings).');
  }
  for (let i = 0; i < visuals.length; i++) {
    const v = visuals[i] || {};
    if (!v.source || !v.titleOrQuery || !v.takeaway || String(v.takeaway).trim().length < 10) {
      failures.push(`Safeguard 8: visualReferences[${i}] must record source, titleOrQuery, and concrete takeaway (>=10 chars).`);
    }
  }
  const libs = Array.isArray(mr.uiLibraries) ? mr.uiLibraries : [];
  if (libs.length < 1) {
    failures.push('Safeguard 8: direction.modernReferences.uiLibraries requires >=1 stack-matched UI or motion library choice.');
  }
  for (let i = 0; i < libs.length; i++) {
    const l = libs[i] || {};
    if (![l.library, l.stack, l.use, l.licenseNote].every(value => typeof value === 'string' && value.trim())) {
      failures.push(`Safeguard 8: uiLibraries[${i}] must record library, stack, use, and licenseNote.`);
    }
    if (workflowVersion >= 13) {
      const field = `Safeguard 8: uiLibraries[${i}]`;
      if (!evidenceKey({ url: l.url })) {
        const file = evidenceKey({ file: l.file });
        if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          failures.push(`${field} must link the inspected HTTP(S) url or an existing local file.`);
        }
      }
      const date = typeof l.observedAt === 'string' ? Date.parse(l.observedAt) : NaN;
      const today = new Date();
      if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== l.observedAt ||
          date > Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) {
        failures.push(`${field}.observedAt must be a valid YYYY-MM-DD inspection date through today.`);
      }
      if (!specificText(l.observation, 12) || isGenericWhy(l.observation) || normId(l.observation) === normId(l.use)) {
        failures.push(`${field}.observation must describe a detail seen in the source, distinct from use (>=12 chars).`);
      }
    }
  }
  if (typeof mr.aestheticEraCheck !== 'string' || mr.aestheticEraCheck.trim().length < 15) {
    failures.push('Safeguard 8: direction.modernReferences.aestheticEraCheck must confirm contemporary era alignment (>=15 chars).');
  }
}

function validatePlaceCheck(p, failures) {
  const pc = p || {};
  if (pc.mapsChecked !== true) failures.push('Place-based brief requires Google Maps verification (placeCheck.mapsChecked = true).');
  if (pc.satelliteChecked !== true) failures.push('Place-based brief requires satellite context check (placeCheck.satelliteChecked = true).');
  if (typeof pc.streetViewDate !== 'string' || !pc.streetViewDate.trim() || pc.currentTenantConfirmed !== true) {
    failures.push('Place-based brief requires Street View capture date and current-tenant verification (reject stale pre-renovation views).');
  }
  if (pc.entranceObserved !== true && pc.entranceGapDisclosed !== true) {
    failures.push('Place-based brief must verify the actual entrance OR explicitly disclose the missing entrance photo gap.');
  }
  if (pc.interiorObserved !== true && pc.interiorGapDisclosed !== true) {
    failures.push('Place-based brief must verify the real interior/atmosphere OR explicitly disclose the gap.');
  }
  if (pc.offeringsAndHoursVerified !== true && pc.conflictDisclosed !== true) {
    failures.push('Place-based brief must verify real offerings, prices, and hours against primary owner sources (or disclose conflicts).');
  }
}

function hasExistingSystemAudit(audit) {
  if (!audit) return false;
  if (typeof audit === 'string') return audit.trim().length >= 20;
  if (typeof audit === 'object') {
    if (typeof audit.summary === 'string' && audit.summary.trim().length >= 20) return true;
    if (typeof audit.notes === 'string' && audit.notes.trim().length >= 20) return true;
    if (Array.isArray(audit.findings) && audit.findings.length >= 1) return true;
    if (Array.isArray(audit.screens) && audit.screens.length >= 1) return true;
  }
  return false;
}

function hasDefectScope(scope) {
  if (!scope) return false;
  if (typeof scope === 'string') return scope.trim().length >= 10;
  if (Array.isArray(scope)) return scope.length >= 1 && scope.every((item) => String(item || '').trim().length >= 3);
  if (typeof scope === 'object') {
    const desc = String(scope.defect || scope.description || scope.target || '').trim();
    if (desc.length >= 10) return true;
    if (Array.isArray(scope.files) && scope.files.length >= 1) return true;
  }
  return false;
}

export function checkDirection(job, { evidenceDir } = {}) {
  const failures = [];
  const warnings = [];

  if (!job || typeof job !== 'object') {
    return { ok: false, stage: 'direction', triage: 'heavy', failures: ['Job must be a valid JSON object'], warnings };
  }

  const triage = resolveScope(job);
  if (!VALID_TRIAGES.has(triage)) {
    failures.push(`Invalid job.triage "${triage}" (must be "heavy", "light", or "tweak").`);
    return { ok: false, stage: 'direction', triage, failures, warnings };
  }

  const d = job.direction || {};
  const industry = getResearchProfile(job.industry || d.industry).id;
  const domains = domainsFor(job.brief, industry).filter(id => DOMAIN_CHECK_INDUSTRIES.has(id));
  const sources = Array.isArray(d.sources) ? d.sources : [];
  const competitors = checkedEntries(d.competitors, 'direction.competitors', failures);
  const applied = Array.isArray(d.appliedLessons) ? d.appliedLessons : [];

  // Intake hard stop (enforced only when direction.intake is present for backwards compatibility)
  if (d.intake && typeof d.intake === 'object' && !Array.isArray(d.intake) && Array.isArray(d.intake.blockingGaps)) {
    const gaps = d.intake.blockingGaps.filter((g) => typeof g === 'string' && g.trim().length > 0).map((g) => g.trim());
    if (gaps.length > 0) {
      failures.push(`Intake hard stop: resolve direction.intake.blockingGaps before designing (${gaps.join('; ')}).`);
    }
  }

  // Guardrails that apply across every triage level
  if (d.placeCheck && d.placeCheck.stockUsedAsPlaceProof !== false) {
    failures.push('Stock or AI imagery may NEVER be used as proof of a real storefront, entrance, or interior.');
  }
  if (d.toolCheck && d.toolCheck.unverifiedAutomationPromised !== false) {
    failures.push('Unsupported automation (auto-charge, silent sync, background SMS) cannot be promised without verified capability.');
  }

  if (triage === 'tweak') {
    const problemText = String(d.peopleProblem || d.problem || '').trim();
    if (problemText.length < 20) {
      failures.push('Tweak triage requires a concrete problem statement (direction.peopleProblem >=20 chars).');
    }
    if (!hasDefectScope(d.defectScope)) {
      failures.push('Tweak triage requires an exact direction.defectScope describing the specific defect(s) and scope.');
    }
    if (sources.length > 0) {
      validateSources(sources, 0, failures);
    }
    validateAppliedLessons(applied, 1, evidenceDir, failures);
    return { ok: failures.length === 0, stage: 'direction', triage, failures, warnings };
  }

  for (let i = 0; i < competitors.length; i++) {
    const c = competitors[i];
    if (typeof c.name !== 'string' || !c.name.trim() || !c.barObserved || !c.gapToBeat) {
      failures.push(`direction.competitors[${i}] must specify name, barObserved, and gapToBeat.`);
    }
  }

  // Safeguard 1: Understand before designing
  validateUnderstanding(d.understanding, failures);

  // 1. Understand & diagnose
  if (!d.peopleProblem || String(d.peopleProblem).trim().length < 20) {
    failures.push('Missing concrete peopleProblem statement (>=20 chars) explaining who struggles and what fails today.');
  }
  if (!d.nextDecision || String(d.nextDecision).trim().length < 10) {
    failures.push('Missing nextDecision specifying the primary action screen one must make obvious.');
  }

  // 2. Primary sources & evidence
  validateSources(sources, triage === 'light' ? 1 : 2, failures);

  // 3. Industry-specific mandatory due diligence (Safeguard 2)
  if (industry === 'unfamiliar') {
    validateUnfamiliarResearch(d.unfamiliarResearch, failures);
  }

  for (const id of domains) validateDomainCheck(id, d.domainCheck, failures);

  if (PLACE_INDUSTRIES.has(industry)) {
    validatePlaceCheck(d.placeCheck, failures);
  }

  if (job.workflowVersion >= 6) failures.push(...directorIssues(job));

  if (triage === 'light') {
    // 3. >=2 competitors OR an existing system audit
    const audited = hasExistingSystemAudit(d.existingSystemAudit);
    if (competitors.length < 2 && !audited) {
      failures.push('Light triage requires >=2 benchmarked competitors in direction.competitors OR a concrete direction.existingSystemAudit.');
    }
    // 4. >=2 verified master lessons
    validateAppliedLessons(applied, 2, evidenceDir, failures);

    if (!d.thesis || String(d.thesis).trim().length < 20) {
      warnings.push('No graphic thesis recorded in direction.thesis (optional in light triage when preserving an existing system).');
    }
    return { ok: failures.length === 0, stage: 'direction', triage, failures, warnings };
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
  }

  // 4. Competitor bar
  if (new Set(competitors.map(c => typeof c.name === 'string' ? c.name.trim().toLowerCase() : '').filter(Boolean)).size < 5) {
    failures.push('Heavy work requires five distinct real-world comparisons.');
  }
  // Current jobs prove the thesis and palette per concept, after research.
  if (needsConcepts(job)) {
    validateConceptIntake(job, failures);
  } else {
    if (!specificText(d.thesis, 20)) {
      failures.push('Missing 1-sentence Swap-Test graphic thesis in direction.thesis.');
    }
    if (d.swapTestPassed !== true) {
      failures.push('Graphic thesis must pass the Swap Test (direction.swapTestPassed = true: false if a competitor name is swapped in).');
    }
    if (!d.paletteOrigin || String(d.paletteOrigin).trim().length < 12) {
      failures.push('Missing direction.paletteOrigin explaining how colors derive from the real place/materials/photography.');
    }
  }

  // 6. Verified master lessons applied with traceable IDs
  validateAppliedLessons(applied, 3, evidenceDir, failures);

  // 7. Safeguard 8: Live scraped niche leaders, visual references (Mobbin/library/galleries), UI libraries & contemporary era check
  validateModernReferences(d.modernReferences, failures, job.workflowVersion);

  return { ok: failures.length === 0, stage: 'direction', triage, failures, warnings };
}

// Check the container before accepting a file. Playback and craft still need review.
function outputHash(file, id) {
  const ext = path.extname(file).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    const image = inspectRasterImage(file);
    if (!image.ok) throw new Error();
    return image.files[0].sha256;
  }
  const bytes = fs.readFileSync(file);
  if (!bytes.some(byte => byte > 32)) throw new Error();
  if (['.mp4', '.mov', '.m4v', '.avif', '.heic'].includes(ext) &&
      (bytes.length < 16 || bytes.toString('latin1', 4, 8) !== 'ftyp' || bytes.readUInt32BE(0) > bytes.length)) throw new Error();
  if (['.mp4', '.mov', '.m4v'].includes(ext) &&
      (!bytes.includes('moov') || !bytes.includes('mdat') || !bytes.includes('vide'))) throw new Error();
  if (ext === '.webm' && (bytes.readUInt32BE(0) !== 0x1a45dfa3 || !bytes.includes('V_'))) throw new Error();
  if (ext === '.svg') {
    const svg = bytes.toString();
    if (!/<svg\b/i.test(svg) || (id === 'mascot' && !/<(?:animate|set\b|script\b)|animation\s*[:\-]|@keyframes/i.test(svg))) throw new Error();
  }
  if (ext === '.json') {
    const animation = JSON.parse(bytes);
    if (![animation?.layers, animation?.frames].some(list => Array.isArray(list) && list.length)) throw new Error();
  }
  const fonts = { '.otf': 'OTTO', '.ttf': '\x00\x01\x00\x00', '.woff': 'wOFF', '.woff2': 'wOF2' };
  if (fonts[ext] && (bytes.length < 12 || bytes.toString('latin1', 0, 4) !== fonts[ext])) throw new Error();
  if (ext === '.otf' || ext === '.ttf') {
    const tables = bytes.readUInt16BE(4);
    if (!tables || 12 + tables * 16 > bytes.length) throw new Error();
  }
  return hash(bytes);
}

function validateArtifacts(job, failures) {
  const c = job?.creation || {};
  const seen = new Set();
  const hashes = {};
  let markdown = '';
  for (const { id, check, formats } of requestedOutputs(job?.brief)) {
    const output = c.outputs?.[id];
    try {
      if (!specificText(output?.observed, 20) || !path.isAbsolute(output.path) ||
          !formats.test(output.path)) throw new Error();
      hashes['output/' + id] = [outputHash(output.path, id), output.path, output.observed];
    } catch {
      failures.push('creation.outputs.' + id + ' needs an absolute path to the finished file and an observed result (>=20 chars). ' + check);
    }
  }
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark' && c.darkModeSupported === false) continue;
    const views = ['320', '390-first', '390', '1440-first', '1440', '1440-stripped'];
    if (c.screenshots?.[theme]?.['390-task'] !== undefined) views.push('390-task');
    if (job.workflowVersion >= 8 && c.screenshots?.[theme]?.['1440-task'] !== undefined) views.push('1440-task');
    for (const view of views) {
      const file = c.screenshots?.[theme]?.[view];
      try {
        if (!path.isAbsolute(file)) throw new Error();
        const real = fs.realpathSync(file);
        if (seen.has(real)) throw new Error();
        const png = screenshot(real, parseInt(view, 10));
        seen.add(real);
        hashes[theme + '/' + view] = hash(png);
      } catch {
        failures.push(`creation.screenshots.${theme}.${view} needs a distinct absolute PNG path at the recorded width.`);
      }
    }
  }
  // Re-running verification can change timings. Bind the reviewed build to its file hashes.
  if (c.receiptPath) {
    try {
      const { target, files } = JSON.parse(fs.readFileSync(c.receiptPath, 'utf8'));
      hashes.build = hash(JSON.stringify([target, files]));
    } catch {
      failures.push('Cannot read creation.receiptPath for the review record.');
    }
  }
  const roughs = new Set();
  for (const [i, rough] of (Array.isArray(c.roughs) ? c.roughs : []).entries()) {
    try {
      if (!path.isAbsolute(rough.skeletonPath)) throw new Error();
      const digest = hash(screenshot(rough.skeletonPath, 390));
      if (roughs.has(digest)) throw new Error();
      roughs.add(digest);
      hashes['rough/' + i] = digest;
    } catch {
      failures.push('creation.roughs[' + i + '].skeletonPath needs a distinct 390px stripped PNG.');
    }
  }
  for (const [key, name] of Object.entries({ designMdPath: 'DESIGN.md', tokensCssPath: 'tokens.css', tokensJsonPath: 'tokens.json' })) {
    try {
      if (!path.isAbsolute(c[key]) || path.basename(c[key]) !== name) throw new Error();
      const bytes = fs.readFileSync(c[key]);
      const text = bytes.toString('utf8').trim();
      if (!text) throw new Error();
      hashes[name] = hash(bytes);
      if (name === 'DESIGN.md') {
        if (!/^#\s+\S/m.test(text) || !/^##[ \t]+\S[^\n]*\n\s*[^#\s]/m.test(text)) throw new Error();
        markdown = text;
      }
      const tiers = ['primitive', 'semantic', 'component'];
      if (name === 'tokens.css' && (!text.includes('oklch(') || tiers.some(t => !text.includes('--' + t + '-')))) throw new Error();
      if (name === 'tokens.json') {
        const tokens = JSON.parse(text);
        if (tiers.some(t => !Object.keys(tokens[t]).length) ||
            !Object.values(tokens.primitive).every(token => token.$value.colorSpace === 'oklch')) throw new Error();
      }
    } catch {
      failures.push(`creation.${key} requires an absolute path to a valid ${name} handoff file.`);
    }
  }
  if (!matchesHandoff(markdown, hashes))
    failures.push('Generated DESIGN.md and tokens do not match. Regenerate the handoff from the source palette.');
  return hash(JSON.stringify(hashes));
}

function usesDirectorWorkflow(job) {
  if (!job || typeof job !== 'object') return false;
  const dir = job.director;
  const fg = job.finalGate;
  const hasDirState = dir && typeof dir === 'object' && (
    (typeof dir.probe?.path === 'string' && dir.probe.path.trim().length > 0) ||
    (typeof dir.tally?.reviewer === 'string' && dir.tally.reviewer.trim().length > 0) ||
    (typeof dir.tally?.verdict === 'string' && dir.tally.verdict.trim().length > 0 && dir.tally.verdict.trim().toLowerCase() !== 'pending') ||
    dir.tally?.canaryPassedDecoy === true
  );
  const sel = fg?.selection;
  const hasSel = sel && typeof sel === 'object' && (
    (typeof sel.by === 'string' && sel.by.trim().length > 0) ||
    (typeof sel.mode === 'string' && sel.mode.trim().length > 0) ||
    (Array.isArray(sel.selectedIds) && sel.selectedIds.length > 0) ||
    (typeof sel.userWords === 'string' && sel.userWords.trim().length > 0)
  );
  const hasFgState = fg && typeof fg === 'object' && (
    (typeof fg.judge === 'string' && fg.judge.trim().length > 0) ||
    (typeof fg.modelFamily === 'string' && fg.modelFamily.trim().length > 0) ||
    fg.canaryChecked === true ||
    fg.canaryPassedDecoy === true ||
    (typeof fg.verdict === 'string' && fg.verdict.trim().length > 0 && fg.verdict.trim().toLowerCase() !== 'pending') ||
    hasPopulatedDirections(fg.directions) ||
    hasSel
  );
  return Boolean(hasDirState || hasFgState);
}

export function needsPolish(job, requirePolish = false) {
  if (resolveScope(job) === 'tweak') return false;
  const p = job?.creation?.polish;
  if (requirePolish || job?.workflowVersion >= 4 || p === null || Array.isArray(p)) return true;
  if (p === undefined) return false;
  return typeof p !== 'object' || Object.keys(p).some(k => k !== 'required' || p.required !== false);
}

// Share results only within a lookup, and only for checks with matching inputs.
export function createGateLookup(job, { evidenceDir, requirePolish, directorsDir = DIRECTORS_DIR } = {}) {
  const polishRequired = needsPolish(job, requirePolish);
  let direction, final, polish, creation;
  const directionGate = () => direction ??= checkDirection(job, { evidenceDir });
  const finalGate = () => final ??= checkFinalGate(job, { requireSelection: true, requirePairedViews: polishRequired });
  const polishGate = () => polish ??= checkPolish(job);
  const creationGate = () => creation ??= validateCreation(job, polishRequired, directionGate, finalGate, polishGate);
  return {
    direction: directionGate,
    final: directorsDir === DIRECTORS_DIR ? finalGate
      : () => checkFinalGate(job, { requireSelection: true, requirePairedViews: polishRequired, directorsDir }),
    polish: directorsDir === DIRECTORS_DIR ? polishGate : () => checkPolish(job, { directorsDir }),
    creation: creationGate,
    review: () => validateReview(job, creationGate()),
  };
}

export function checkCreation(job, { evidenceDir, requirePolish } = {}) {
  return createGateLookup(job, { evidenceDir, requirePolish }).creation();
}

function validateCreation(job, polishRequired, directionGate, finalGate, polishGate) {
  const dirResult = directionGate();
  const failures = [];
  const warnings = [...dirResult.warnings];
  const triage = dirResult.triage || 'heavy';

  if (!dirResult.ok) {
    failures.push(`Direction gate must pass before creation (${dirResult.failures.length} direction failure(s)).`);
  }

  const c = job?.creation || {};

  // 1. Logo gate for new brands
  if (needsNewMark(job)) {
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

  // 2. Three distinct rough directions + grey skeleton test for major redesigns
  const roughs = checkedEntries(c.roughs, 'creation.roughs', failures);
  if (triage === 'heavy') {
    if (roughs.length < 3) {
      failures.push('Creation requires 3 distinct rough first-screen directions built in separate contexts.');
    } else {
      const skeletons = new Set(roughs.map((r) => String(r.skeleton || '').trim().toLowerCase()).filter(Boolean));
      if (skeletons.size < 3 || skeletons.size < roughs.length) {
        failures.push('All rough directions must have distinct colour-stripped structural skeletons (redraw any duplicates).');
      }
      for (const axis of ['sequence', 'unitOfInteraction', 'divisionOfLabour', 'entryPoint', 'commitmentPoint']) {
        const values = roughs.map(r => String(r[axis] || '').trim().toLowerCase());
        if (values.includes('') || new Set(values).size < 3) {
          failures.push(`Describe how the three directions differ in ${axis}.`);
        }
      }
      if (roughs.some((r) => r.greySkeletonChecked !== true)) {
        failures.push('Every rough direction must complete the colour-stripped grey skeleton comparison.');
      }
      // Safeguard 4: Every rough must state a concrete weakness challenging that direction
      for (let i = 0; i < roughs.length; i++) {
        const r = roughs[i];
        if (typeof r?.weakness !== 'string' || r.weakness.trim().length < 10) {
          failures.push(`Safeguard 4: creation.roughs[${i}] ("${r?.name || i}") must include a concrete weakness (>=10 chars) challenging that direction.`);
        }
      }
    }

    // Safeguard 4: Explicit direction challenge & pruning log
    const dc = c.directionChallenge;
    if (!dc || typeof dc !== 'object' || Array.isArray(dc)) {
      failures.push('Safeguard 4: Heavy creation requires creation.directionChallenge (chosenRough, whyItWinsAgainstObjectives, whatWasRemoved).');
    } else {
      const roughNames = new Set(roughs.map((r) => String(r?.name || '').trim()).filter(Boolean));
      const chosen = String(dc.chosenRough || '').trim();
      if (!chosen || !roughNames.has(chosen)) {
        failures.push(`Safeguard 4: creation.directionChallenge.chosenRough ("${chosen || 'missing'}") must match one rough's name.`);
      }
      if (needsConcepts(job)) {
        const selected = job.finalGate?.selection?.selectedIds;
        if (!Array.isArray(selected) || !selected.some(id => normId(id) === normId(chosen))) {
          failures.push('The chosenRough must be part of the owner’s pick or blend.');
        }
      }
      if (typeof dc.whyItWinsAgainstObjectives !== 'string' || dc.whyItWinsAgainstObjectives.trim().length < 15) {
        failures.push('Safeguard 4: creation.directionChallenge.whyItWinsAgainstObjectives must concretely explain why the chosen rough wins (>=15 chars).');
      }
      const removed = Array.isArray(dc.whatWasRemoved)
        ? dc.whatWasRemoved.filter((item) => typeof item === 'string' && item.trim().length >= 5)
        : [];
      if (removed.length < 1) {
        failures.push('Safeguard 4: creation.directionChallenge.whatWasRemoved must list at least 1 concrete item removed or simplified (>=5 chars).');
      }
    }
  }

  // 3. Viewports designed separately & measured zero overflow (no honor-system nulls)
  const artifactSha256 = validateArtifacts(job, failures);
  const vp = c.viewports || {};
  for (const w of ['320', '390', '768', '1440']) {
    if (!vp[w] || vp[w].checked !== true) {
      failures.push(`Viewport ${w}px must be explicitly designed and verified.`);
    } else if (
      vp[w].horizontalOverflowPx === null
      || vp[w].horizontalOverflowPx === undefined
      || typeof vp[w].horizontalOverflowPx !== 'number'
      || Number.isNaN(vp[w].horizontalOverflowPx)
    ) {
      failures.push(`Viewport ${w}px overflow not measured`);
    } else if (vp[w].horizontalOverflowPx > 0) {
      failures.push(`Viewport ${w}px has horizontal overflow (${vp[w].horizontalOverflowPx}px > 0).`);
    }
  }

  // 4. Measured contrast (never rounded up)
  const contrast = c.contrast || {};
  if (typeof contrast.minTextRatio !== 'number' || Number.isNaN(contrast.minTextRatio) || contrast.minTextRatio < 4.5) {
    failures.push(`Minimum body/small text contrast must be >= 4.5:1 (got ${contrast.minTextRatio}).`);
  }
  if (typeof contrast.minUiRatio !== 'number' || Number.isNaN(contrast.minUiRatio) || contrast.minUiRatio < 3.0) {
    failures.push(`Minimum large-text/UI control contrast must be >= 3.0:1 (got ${contrast.minUiRatio}).`);
  }

  // 5. Typography & interactive states
  if (!c.typography || !Array.isArray(c.typography.families) || c.typography.families.length < 1 || c.typography.families.length > 3) {
    failures.push('Typography must specify 1-3 deliberate font families with clear functional roles.');
  }
  const states = c.interactiveStates || {};
  for (const st of ['hover', 'focus', 'loading', 'empty', 'error', 'retry', 'done']) {
    if (states[st] !== true) {
      failures.push(`Interactive state "${st}" must be implemented and verified.`);
    }
  }
  if (c.reducedMotionChecked !== true) {
    failures.push('prefers-reduced-motion behavior must be explicitly tested.');
  }

  // 6. Non-negotiable slop bans (reject null/unverified slopFlags)
  if (c.slopFlags === null || c.slopFlags === undefined || typeof c.slopFlags !== 'object' || Array.isArray(c.slopFlags)) {
    failures.push('creation.slopFlags cannot be null or unverified; run verifyStatic/verifyTarget and record verified slop flags.');
  } else {
    if (c.slopFlags.verified !== true) {
      failures.push('creation.slopFlags.verified must be true after inspection.');
    }
    for (const ban of NON_NEGOTIABLE_BANNED_FLAGS) {
      if (typeof c.slopFlags[ban] !== 'boolean') {
        failures.push('Record creation.slopFlags.' + ban + ' after inspection.');
      } else if (c.slopFlags[ban] === true) {
        failures.push(`Triggered non-negotiable slop ban: ${ban} — restart direction, do not patch.`);
      }
    }
  }

  // 7. A web result needs actual render evidence for the submitted target.
  const industry = String(job?.industry || job?.direction?.industry || '').toLowerCase();
  const lane = DIRECTORS[job?.director?.id || job?.medium]?.proofLane;
  const artwork = lane === 'raster';
  const web = lane ? lane === 'dom' : !NON_WEB_INDUSTRIES.has(industry) || /\b(web|website|site|landing page|browser)\b/i.test(job?.brief);
  if (artwork && polishRequired && !c.receiptPath) failures.push('Artwork requires creation.receiptPath from verify-print.');
  if (web && !c.receiptPath) failures.push('Web creation requires creation.receiptPath from verify --browser.');
  if (web && !c.targetFiles) failures.push('Web creation requires creation.targetFiles for the verified local target.');
  if (c.receiptPath) {
    const rc = artwork
      ? verifyPrintReceipt(c.receiptPath, c.targetFiles)
      : verifyReceipt(c.receiptPath, c.targetFiles, { requireBrowser: web, requireBothSchemes: true });
    warnings.push(...rc.warnings);
    if (web && Array.isArray(job.review?.keepSelectors) && job.review.keepSelectors.length) {
      const visible = rc.receipt?.browser?.selectors;
      if (!Array.isArray(visible) || job.review.keepSelectors.some(s => !visible.includes(s))) {
        failures.push('review.keepSelectors must match visible elements in the browser receipt.');
      }
    }
    if (!rc.ok) {
      for (const f of rc.failures) {
        failures.push(`Receipt check (${c.receiptPath}): ${f}`);
      }
    }
  }

  // 8. Keep standalone gates in step with next, including pending v5 Light probes.
  const directed = usesDirectorWorkflow(job);
  if (needsTally(job) && (job.workflowVersion >= 5 || (directed && job.director))) {
    for (const f of checkTally(job).failures) failures.push('Stage 4 tally: ' + f);
  }
  if (triage === 'heavy' && (directed || polishRequired)) {
    const gate = finalGate();
    for (const f of gate.failures) failures.push('Stage 6 final gate: ' + f);
  }

  // 9. Craft polish: only when required or the job has started recording it.
  if (polishRequired) {
    const polishRes = polishGate();
    failures.push(...polishRes.failures);
    warnings.push(...polishRes.warnings);
  }

  return { ok: failures.length === 0, stage: 'creation', failures, warnings, artifactSha256 };
}

const identity = value => typeof value === 'string' ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') : '';

export function isSelfReviewer(value) {
  return /^(?:the)?(?:mira|self|builder|author|sameagent)(?:v?\d|ai|review(?:er)?|agent|field|director|tally|final|judge|gate)*$/.test(identity(value));
}

function validateColdRead(job, failures) {
  const r = job?.review || {};
  const author = identity(job?.creation?.author);
  const reviewer = identity(r.reviewer);
  if (!author) failures.push('Missing creation.author identifier.');
  if (!reviewer) failures.push('Missing review.reviewer identifier.');
  else if (isSelfReviewer(reviewer) || reviewer === author) {
    failures.push(`Reviewer ("${reviewer}") cannot approve Mira's work (author: "${author || 'unspecified'}"). Mira never approves her own work.`);
  }
  if (r.independentContext !== true) failures.push('review.independentContext must be true.');
  if (r.cold390FirstChecked !== true) {
    failures.push('Independent reviewer must inspect 390-first.png cold before seeing desktop screens or notes.');
  }
  if ([r.firstThingSeen, r.purposeUnderstood, r.nextActionObvious].some(s => typeof s !== 'string' || !s.trim())) {
    failures.push('Cold inspection must record firstThingSeen, purposeUnderstood, and nextActionObvious.');
  }
}

function coldDigest(job, recordedAt, artifactSha256) {
  const r = job?.review || {};
  return hash(JSON.stringify([
    recordedAt, artifactSha256, job?.brief, job?.creation?.author, r.reviewer,
    r.firstThingSeen, r.purposeUnderstood, r.nextActionObvious,
  ]));
}

export function captureReviewProof(job) {
  const failures = [];
  validateColdRead(job, failures);
  if (job?.review?.verdict !== 'pending' || job.review.completedAt) {
    failures.push('Record the cold read before the verdict, while review.verdict is pending.');
  }
  const artifactSha256 = validateArtifacts(job, failures);
  if (failures.length) throw new Error(failures.join('\n'));
  const recordedAt = new Date().toISOString();
  return { recordedAt, sha256: coldDigest(job, recordedAt, artifactSha256) };
}

export const COLD_READ_REQUIRED = 'review.proof is missing or stale. Repeat the cold read and run review-proof before full inspection.';

export function checkReview(job, { evidenceDir, requirePolish } = {}) {
  return createGateLookup(job, { evidenceDir, requirePolish }).review();
}

function validateReview(job, createResult) {
  const failures = [];
  const warnings = [...createResult.warnings];

  if (!createResult.ok) {
    failures.push(...createResult.failures);
  }

  const r = job?.review || {};
  validateColdRead(job, failures);
  if (job?.workflowVersion >= 6 && resolveScope(job) === 'light') {
    const builder = canonicalModelFamily(job.creation?.authorModelFamily);
    const reviewer = canonicalModelFamily(r.modelFamily);
    if (!builder || !reviewer || builder === reviewer) {
      failures.push('Light work needs review.modelFamily different from creation.authorModelFamily.');
    }
  }
  const stage4Reviewer = identity(job?.director?.tally?.reviewer);
  if (stage4Reviewer && identity(r.reviewer) === stage4Reviewer) {
    failures.push('Final reviewer cannot be the same Stage 4 Field Director who contributed fixes/bans.');
  }
  const stamp = r.proof?.recordedAt;
  if (typeof stamp !== 'string' || !Number.isFinite(Date.parse(stamp)) ||
      r.proof.sha256 !== coldDigest(job, stamp, createResult.artifactSha256)) {
    failures.push(COLD_READ_REQUIRED);
  }
  if (typeof r.completedAt !== 'string' || !(Date.parse(r.completedAt) >= Date.parse(stamp)) || Date.parse(r.completedAt) > Date.now()) {
    failures.push('review.completedAt must record a real completion time after the cold inspection.');
  }
  if (r.keyboardChecked !== true) failures.push('review.keyboardChecked must be true.');
  for (const key of ['browser90', 'browser110', 'text200', 'svg4x']) {
    if (r.zoom?.[key] !== true) failures.push(`review.zoom.${key} must be verified.`);
  }
  const keep = r.keepSelectors;
  if (!Array.isArray(keep) || keep.length < 3 || keep.length > 5 || new Set(keep).size !== keep.length ||
      keep.some(s => typeof s !== 'string' || !/^[.#][\w-]+$/.test(s))) {
    failures.push('review.keepSelectors must lock 3-5 distinct class or ID selectors.');
  }

  const observations = ['surface', 'tokens', 'loading', 'empty', 'error', 'retry', 'done'];
  if (resolveScope(job) !== 'heavy' || job?.steering?.length) observations.push('scope');
  if (job?.workflowVersion >= 6 && resolveScope(job) !== 'tweak') observations.push('imagery');
  for (const key of observations) {
    if (!specificText(r.observations?.[key], 12)) {
      failures.push('review.observations.' + key + ' must describe what the reviewer observed.');
    }
  }

  // 3. Factual, functional, visual & blind comparison checks
  const sources = job?.direction?.sources;
  if (!Array.isArray(sources) || !sources.some(s => ['given', 'verified'].includes(s?.status) && s.observedAt)) {
    failures.push('Review requires dated primary evidence in direction.sources.');
  }
  if (r.factsVerifiedAgainstSources !== true) {
    failures.push('Every visible fact, price, hour, address, and image must be independently verified against primary sources.');
  }
  if (r.interactiveControlsVerified !== true) {
    failures.push('Safeguard 5: review.interactiveControlsVerified must be true (every interactive control exercised with real state changes, zero placebo controls).');
  }
  if (r.visualConsistencyChecked !== true) {
    failures.push('Safeguard 5: review.visualConsistencyChecked must be true (type scale, spacing rhythm, imagery lighting, and states checked across viewports).');
  }
  if (r.blindBenchmarkDone !== true) {
    failures.push('Safeguard 5: review.blindBenchmarkDone must confirm the blind comparison.');
  }
  if (typeof r.looksMachineMade !== 'boolean') {
    failures.push('review.looksMachineMade needs an explicit visual decision after inspection.');
  } else if (r.looksMachineMade) {
    failures.push('Blind reviewer flagged design as machine-made/AI-slop — must restart at 03_create Step 2.');
  }

  // 4. Zero unresolved critical/blocking findings
  const findings = checkedEntries(r.findings, 'review.findings', failures);
  if (!findings.length) failures.push('review.findings requires an Observation / Problem / Fix table, including a pass row for a clean review.');
  for (const [i, finding] of findings.entries()) {
    for (const field of ['observation', 'problem', 'fix']) {
      if (typeof finding?.[field] !== 'string' || !finding[field].trim()) failures.push(`review.findings[${i}].${field} is required.`);
    }
    const raw = typeof finding?.severity === 'string' ? finding.severity.trim().toLowerCase() : '';
    const severity = ['blocking', 'fail'].includes(raw) ? 'blocker' : raw;
    if (!['pass', 'minor', 'major', 'critical', 'blocker'].includes(severity)) {
      failures.push(`review.findings[${i}].severity must be pass, minor, major, critical or blocker.`);
    } else if (['major', 'critical', 'blocker'].includes(severity) && finding.resolved !== true) {
      failures.push(`review.findings[${i}] is an unresolved ${severity}.`);
    }
  }

  // 5. Preference promotion guard: ONLY explicit owner verdict can promote a taste rule
  const promotions = checkedEntries(r.promotedPreferences, 'review.promotedPreferences', failures);
  for (let i = 0; i < promotions.length; i++) {
    const actor = String(promotions[i].by || '').toLowerCase();
    if (actor !== 'owner') {
      failures.push(`review.promotedPreferences[${i}] rejected: only explicit owner verdict (by: "owner") can promote a taste preference.`);
    }
  }

  // 6. Verdict parity
  if (r.verdict !== 'pass') {
    failures.push(`Review verdict is "${r.verdict || 'missing'}" (must be "pass" to present as ready).`);
  }

  return { ok: failures.length === 0, stage: 'review', failures, warnings };
}
