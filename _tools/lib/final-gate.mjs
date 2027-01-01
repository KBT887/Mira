/**
 * Stage 6 Final Slop & Divergence Gate + 15-second Pick-or-Blend selection validator.
 * Enforces 3-way independence (builder != Stage 4 director != Stage 6 judge),
 * canary decoy checks, retry caps (cleared on honest drops), honest "never pad to 3",
 * mandatory per-slot receipt binding to renderPaths, 32x32 wireframe divergence,
 * and owner Pick-or-Blend selection.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DIRECTORS, routeDirector } from './routing.cjs';
import {
  blindPacketBase,
  DIRECTORS_DIR,
  canonicalModelFamily,
  isBoilerplateTell,
  normId,
} from './director.mjs';
import { isSelfReviewer, needsPolish, specificText } from './gates.mjs';
import { checkDivergence, hasDecisionPath, inspectRender, skeletonDigests } from './divergence.mjs';
import { checkConceptContrasts, needsConcepts } from './concepts.mjs';
import { verifyReceipt } from './verify.mjs';
import { verifyPrintReceipt } from './print-verify.mjs';
import { checkCanary } from './decoy-pool.mjs';

export const MAX_POLISH_RETRIES = 2;

const REQUIRED_FINAL_GATE_FIELDS = [
  'judge',
  'modelFamily',
  'independentContext',
  'blindFirewallConfirmed',
  'maxPolishRetries',
  'directions',
  'selection',
  'verdict',
];

function normFilePath(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const resolved = path.resolve(value).replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function receiptMatchesRenderPath(receiptTarget, renderPath) {
  const rt = normFilePath(receiptTarget);
  const rp = normFilePath(renderPath);
  if (!rt || !rp) return false;
  if (rt === rp) return true;
  if (fs.existsSync(receiptTarget) && fs.statSync(receiptTarget).isDirectory()) {
    return rp.startsWith(rt + '/');
  }
  return false;
}

function verifySlotReceipt(proofPath, { requireBrowser }) {
  if (typeof proofPath !== 'string' || !proofPath.trim() || !path.isAbsolute(proofPath)) {
    return { ok: false, failures: [`proofPath must be an absolute path to a JSON receipt (got ${JSON.stringify(proofPath)}).`], receipt: null };
  }
  if (path.extname(proofPath).toLowerCase() !== '.json') {
    return { ok: false, failures: [`proofPath must point to a .json receipt file: ${proofPath}`], receipt: null };
  }
  if (!fs.existsSync(proofPath) || !fs.statSync(proofPath).isFile()) {
    return { ok: false, failures: [`Receipt file not found: ${proofPath}`], receipt: null };
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(proofPath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (err) {
    return { ok: false, failures: [`Invalid receipt JSON at ${proofPath}: ${err.message}`], receipt: null };
  }
  if (parsed?.kind === 'mira-print-receipt') {
    if (requireBrowser) {
      return { ok: false, failures: ['DOM proof requires a full browser verification receipt.'], receipt: null };
    }
    return verifyPrintReceipt(proofPath);
  }
  const hasBrowserProof = parsed?.mode === 'full' || parsed?.browser?.browserStatus === 'passed';
  return verifyReceipt(proofPath, undefined, { requireBrowser, requireBothSchemes: requireBrowser || hasBrowserProof });
}

const PAIRED_VIEWS = {
  dom: {
    description: 'paired mobile+desktop views (300-500px mobile and at least 1000px desktop, both at least 240px high)',
    first: (width, height) => width >= 300 && width <= 500 && height >= 240,
    second: (width, height) => width >= 1000 && height >= 240,
  },
  raster: {
    description: 'paired thumbnail and full-resolution views (240-500px thumbnail and over 500px full, both at least 160px high)',
    first: (width, height) => width >= 240 && width <= 500 && height >= 160,
    second: (width, height) => width > 500 && height >= 160,
  },
  native: {
    description: 'paired 320px and 390px native phone views (both at least 240px high)',
    first: (width, height) => width === 320 && height >= 240,
    second: (width, height) => width === 390 && height >= 240,
  },
};

function checkPairedViews(renderPaths, proofLane, skeletons, seenRenders, id, pairs, decisionPath) {
  const { description, first, second } = PAIRED_VIEWS[proofLane];
  let firstView, secondView;
  const failures = [];
  for (const file of renderPaths) {
    if (!/\.png$/i.test(file)) continue;
    const image = inspectRender(file);
    if (!image || skeletons.has(image.digest)) {
      if (file === decisionPath) failures.push(`Direction "${id}" needs a real render for decisionPath.`);
      continue;
    }
    const { width, height, digest } = image;
    const isFirst = first(width, height);
    const isSecond = second(width, height);
    if (!isFirst && !isSecond) continue;
    const owner = seenRenders.get(digest);
    if (owner && owner !== id) {
      failures.push(`Duplicate PNG render across passing directions "${owner}" and "${id}": ${file}.`);
      continue;
    }
    seenRenders.set(digest, id);
    if (file === decisionPath) continue;
    if (isFirst) firstView ||= file;
    if (isSecond) secondView ||= file;
  }
  if (firstView && secondView) {
    pairs.set(id, [firstView, secondView]);
  } else {
    failures.push(`Direction "${id}" lacks ${description} in renderPaths. Supply both source PNGs.`);
  }
  return failures;
}

/**
 * Emit a blind-firewalled packet for the Stage 6 Final Slop & Divergence Judge.
 * Strips builder reasoning, probe internals, Stage 4 reviewer identity/aiTells/fixes, and review state.
 */
export function buildFinalGatePacket(job, { directorsDir = DIRECTORS_DIR } = {}) {
  const safeJob = job && typeof job === 'object' ? job : {};
  const tallyItems = Array.isArray(safeJob.director?.tally?.items) ? safeJob.director.tally.items : [];
  const keeps = tallyItems
    .filter((item) => item && typeof item === 'object' && String(item.verdict || '').toLowerCase() === 'keep')
    .map((item) => ({
      ...(item.id ? { id: item.id } : {}),
      kind: item.kind || null,
      locus: item.locus || '',
    }));
  const kills = tallyItems
    .filter((item) => item && typeof item === 'object' && String(item.verdict || '').toLowerCase() === 'kill')
    .map((item) => ({
      locus: item.locus || '',
      banRule: item.banRule || '',
    }));

  const rawDirs = Array.isArray(safeJob.finalGate?.directions) ? safeJob.finalGate.directions : [];
  const directions = rawDirs
    .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
    .map((entry) => ({
      id: entry.id || '',
      ...(!(safeJob.workflowVersion >= 8) && { archetype: entry.archetype || '' }),
      skeletonPath: entry.skeletonPath || '',
      renderPaths: !Array.isArray(entry.renderPaths) ? [] : safeJob.workflowVersion >= 11
        ? entry.renderPaths.filter(p => typeof p === 'string' && path.isAbsolute(p))
        : structuredClone(entry.renderPaths),
      ...(safeJob.workflowVersion >= 11 && hasDecisionPath(entry) && { decisionPath: entry.decisionPath }),
      proofPath: entry.proofPath || '',
      retainedKeeps: Array.isArray(entry.retainedKeeps) ? structuredClone(entry.retainedKeeps) : [],
      ...(!(safeJob.workflowVersion >= 8) && {
        thesis: entry.thesis || '',
        bestFor: entry.bestFor || '',
        biggestRisk: entry.biggestRisk || '',
      }),
    }));

  return {
    ...blindPacketBase(safeJob, directorsDir),
    tallyRules: { keeps, kills },
    directions,
    requiredFinalGateFields: [
      ...REQUIRED_FINAL_GATE_FIELDS,
      ...(safeJob.workflowVersion >= 6 ? [] : ['canaryChecked', 'canaryPassedDecoy']),
      ...(needsConcepts(safeJob) ? ['conceptContrasts'] : []),
    ],
    ...(needsConcepts(safeJob) && {
      conceptReview: 'Compare each draft with actual peers at delivery size. Name its weakest visible detail. Reject generic substitutes or misleading product views. Compare each passing pair on the renders. Record {ids, distinct, evidence} in conceptContrasts. Only confirm distinct when a different idea changes what people see and do. Discard changes of name, paint or layout alone. Respect supplied constraints.' +
        (safeJob.workflowVersion >= 9 ? ' Cover the name. What makes the whole composition recognizable at both sizes? Reject novelty confined to an accent or novelty that obscures the task.' : '') +
        (safeJob.workflowVersion >= 10 ? ' Start with the smaller render. For every pass, even a sole survivor, record directions[].firstRead in your own words. Give the visible cue and its location (cue, 8+ characters), the action and expected result or takeaway (meaning, 12+), and the distinctive feature that survives both sizes (signature, 12+). If you have to guess, return the draft for repair or drop it.' : ''),
    }),
    ...(safeJob.workflowVersion >= 11 && needsConcepts(safeJob) && {
      decisionCheck: 'Read the smallest opening first. Does the strongest cue point to the first action or distinction? Reject interactive work without a changed view. Predict the outcome before opening decisionPath. Record what changed or what the static comparison reveals in firstRead.meaning. In firstRead.signature name the relationship a plain list would lose. If only decoration disappears, return the draft for a new composition.' +
        (safeJob.workflowVersion >= 12 ? ' In firstRead.contrast compare the leading cue with the next most visible detail (12+ characters). Set firstRead.focus to competing if the eye goes to the wrong place, decorative if removing the main device costs no understanding, or clear only if both tests pass.' : ''),
    }),
    firewall: {
      blind: true,
      strippedFields: [
        'creation',
        'director.probe',
        'director.tally.reviewer',
        'director.tally.aiTells',
        'director.tally.items[verdict=fix]',
        'review',
        'finalGate.judge',
        ...(safeJob.workflowVersion >= 8 ? ['directions[].archetype', 'directions[].thesis', 'directions[].bestFor', 'directions[].biggestRisk'] : []),
      ],
    },
  };
}

function checkFirstReads(gate, passing, failures, requireFocus) {
  const key = text => normId(text).replace(/\p{N}+$/u, '');
  const prior = new Set(gate.directions.flatMap(slot => [
    slot?.thesis, slot?.bestFor, slot?.biggestRisk, slot?.concept?.composition,
    slot?.concept?.visualDevice, slot?.concept?.experience, slot?.concept?.paletteOrigin,
  ]).map(key));
  for (const rows of [gate.proposalReview?.originality, gate.proposalReview?.pairs, gate.conceptContrasts]) {
    if (Array.isArray(rows)) for (const row of rows) prior.add(key(row?.evidence));
  }
  // Different drafts can legitimately share a control and its outcome.
  const signatures = new Set();
  const fields = ['cue', 'meaning', 'signature'];
  if (requireFocus) fields.push('contrast');
  for (const { id, firstRead } of passing) {
    if (requireFocus && firstRead?.focus !== 'clear') {
      failures.push(`Direction "${id}" requires a clear firstRead.focus before selection.`);
    }
    const seen = new Set();
    for (const field of fields) {
      const text = firstRead?.[field];
      const value = key(text);
      if (!specificText(text, field === 'cue' ? 8 : 12) || isBoilerplateTell(text) ||
          prior.has(value) || seen.has(value) || (field === 'signature' && signatures.has(value))) {
        failures.push(`Direction "${id}" needs an independent firstRead.${field} from the paired renders.`);
      }
      seen.add(value);
    }
    signatures.add(key(firstRead?.signature));
  }
}

/**
 * Validate Stage 6 Final Slop & Divergence Gate and optional owner Pick-or-Blend selection.
 */
export function checkFinalGate(job, { requireSelection = false, requirePairedViews = false, maxOverlap = 0.70, directorsDir = DIRECTORS_DIR } = {}) {
  const judgeFailures = [];
  const selectionFailures = [];
  const warnings = [];
  const pairs = [];
  const summary = {
    total: 0,
    passing: 0,
    dropped: 0,
    retryCapExceeded: false,
    allDropped: false,
    judgePassed: false,
    selected: false,
    pairedViewsChecked: false,
  };
  let allPassingHavePairedViews = true;

  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    const failures = ['Job must be a valid JSON object.'];
    return { ok: false, stage: 'final-gate', summary, pairs, judgeFailures: failures, selectionFailures, failures, warnings };
  }

  const fg = job.finalGate;
  if (!fg || typeof fg !== 'object' || Array.isArray(fg)) {
    const failures = ['Missing job.finalGate object for Stage 6 Final Slop & Divergence Gate.'];
    return { ok: false, stage: 'final-gate', summary, pairs, judgeFailures: failures, selectionFailures, failures, warnings };
  }

  const directorId = String(job.director?.id || '').trim().toLowerCase();
  if (directorId && !fs.existsSync(path.join(directorsDir, `${directorId}.md`))) {
    warnings.push(`Matched director card missing at directors/${directorId}.md.`);
  }

  // A blind judge cannot have seen the proposals or contributed to a draft.
  const authorNorm = normId(job.creation?.author);
  const stage4Norm = normId(job.director?.tally?.reviewer);
  const judgeNorm = normId(fg.judge);
  if (typeof fg.judge !== 'string' || !fg.judge.trim() || !judgeNorm) {
    judgeFailures.push('Missing finalGate.judge identifier.');
  } else if (isSelfReviewer(fg.judge) || (authorNorm && judgeNorm === authorNorm)) {
    judgeFailures.push(`Stage 6 judge ("${fg.judge}") cannot be the builder or Mira (author: "${job.creation?.author || 'unspecified'}").`);
  } else if (stage4Norm && judgeNorm === stage4Norm) {
    judgeFailures.push(`Stage 6 judge ("${fg.judge}") cannot be the same Stage 4 Field Director who contributed fixes/bans.`);
  } else if (job.workflowVersion >= 9 && (judgeNorm === normId(fg.proposalReview?.contextId) ||
      (Array.isArray(fg.directions) && fg.directions.some(slot => judgeNorm === normId(slot?.concept?.contextId))))) {
    judgeFailures.push('The blind judge cannot be a concept designer or the proposal critic.');
  }

  if (fg.independentContext !== true) {
    judgeFailures.push('finalGate.independentContext must be true (fresh context with no builder or Stage 4 history).');
  }
  if (fg.blindFirewallConfirmed !== true) {
    judgeFailures.push('finalGate.blindFirewallConfirmed must be true (use final-gate-packet to strip coaching history).');
  }

  const authorFamily = canonicalModelFamily(job.creation?.authorModelFamily);
  const judgeFamily = canonicalModelFamily(fg.modelFamily);
  if (typeof job.creation?.authorModelFamily !== 'string' || job.creation.authorModelFamily.trim().length < 2 || !authorFamily) {
    judgeFailures.push('creation.authorModelFamily must name the builder model family (>=2 chars) to enforce cross-model judging.');
  }
  if (typeof fg.modelFamily !== 'string' || fg.modelFamily.trim().length < 2 || !judgeFamily) {
    judgeFailures.push('finalGate.modelFamily must name the Stage 6 judge model family (>=2 chars).');
  } else if (authorFamily && judgeFamily === authorFamily) {
    judgeFailures.push(`finalGate.modelFamily ("${fg.modelFamily}") must differ from creation.authorModelFamily ("${job.creation.authorModelFamily}").`);
  }

  const stage4Family = canonicalModelFamily(job.director?.tally?.modelFamily);
  if (stage4Family && judgeFamily && stage4Family === judgeFamily) {
    warnings.push(`Stage 6 judge shares model family "${judgeFamily}" with Stage 4 Field Director; prefer a third model family when available.`);
  }

  const viewPairs = new Map();

  // Retry budget
  const maxPolishRetries = fg.maxPolishRetries === undefined ? MAX_POLISH_RETRIES : fg.maxPolishRetries;
  if (!Number.isInteger(maxPolishRetries) || maxPolishRetries < 0 || maxPolishRetries > MAX_POLISH_RETRIES) {
    judgeFailures.push(`finalGate.maxPolishRetries must be an integer between 0 and ${MAX_POLISH_RETRIES}.`);
  }

  // Per-direction checks
  const rawDirs = fg.directions;
  const passing = [];
  const dropped = [];
  const seenIds = new Set();
  const seenProofPaths = new Set();
  const seenReceiptTargets = new Set();
  const proofLane = (Object.hasOwn(DIRECTORS, directorId) ? DIRECTORS[directorId] : routeDirector(job.brief || '', {
    industry: job.industry || job.direction?.industry || '',
    medium: job.medium || '',
  })).proofLane;
  const declaredLane = job.director?.proofLane;
  if (declaredLane !== undefined && declaredLane !== proofLane) {
    judgeFailures.push(`director.proofLane must match the routed director lane "${proofLane}" (got ${JSON.stringify(declaredLane)}).`);
  }
  const enforcePairs = requirePairedViews || needsPolish(job);
  const seenRenders = new Map();

  if (!Array.isArray(rawDirs) || rawDirs.length < 1 || rawDirs.length > 3) {
    judgeFailures.push('finalGate.directions must contain 1 to 3 direction slots.');
  } else {
    summary.total = rawDirs.length;
    const skeletons = skeletonDigests(rawDirs);
    for (let i = 0; i < rawDirs.length; i++) {
      const slot = rawDirs[i];
      if (!slot || typeof slot !== 'object' || Array.isArray(slot)) {
        judgeFailures.push(`finalGate.directions[${i}] must be an object.`);
        continue;
      }
      const id = typeof slot.id === 'string' ? slot.id.trim() : '';
      const idNorm = normId(id);
      if (!id || !idNorm) {
        judgeFailures.push(`finalGate.directions[${i}].id is required.`);
        continue;
      }
      if (seenIds.has(idNorm)) {
        judgeFailures.push(`Duplicate direction id "${id}" in finalGate.directions.`);
        continue;
      }
      seenIds.add(idNorm);

      const status = typeof slot.status === 'string' ? slot.status.trim().toLowerCase() : '';
      const retries = slot.polishRetriesUsed === undefined ? 0 : slot.polishRetriesUsed;
      if (!Number.isInteger(retries) || retries < 0) {
        judgeFailures.push(`Direction "${id}" polishRetriesUsed must be a non-negative integer.`);
      } else if (status !== 'drop' && Number.isInteger(maxPolishRetries) && maxPolishRetries >= 0 && retries > maxPolishRetries) {
        summary.retryCapExceeded = true;
        judgeFailures.push(`Direction "${id}" exceeded polish retry cap (${retries}/${maxPolishRetries}) — escalate to human or drop the slot.`);
      }

      if (status === 'drop') {
        const reason = typeof slot.droppedReason === 'string' ? slot.droppedReason.trim() : '';
        if (reason.length < 10 || isBoilerplateTell(reason)) {
          judgeFailures.push(`Dropped direction "${id}" must record a concrete droppedReason (>=10 chars).`);
        }
        dropped.push(slot);
      } else if (status === 'pass') {
        if (slot.prescanPassed !== true) {
          judgeFailures.push(`Passing direction "${id}" requires prescanPassed: true.`);
        }
        const renderPaths = Array.isArray(slot.renderPaths)
          ? slot.renderPaths.filter((p) => typeof p === 'string' && p.trim().length > 0 && path.isAbsolute(p))
          : [];
        if (!renderPaths.length || renderPaths.some((p) => !fs.existsSync(p))) {
          judgeFailures.push(`Passing direction "${id}" requires renderPaths with at least 1 existing absolute file or directory path.`);
        }
        if (typeof slot.proofPath !== 'string' || !slot.proofPath.trim()) {
          judgeFailures.push(`Passing direction "${id}" requires proofPath pointing to a verified JSON receipt.`);
        } else {
          const proofNorm = normFilePath(slot.proofPath);
          if (seenProofPaths.has(proofNorm)) {
            judgeFailures.push(`Duplicate proofPath across passing directions: "${slot.proofPath}" cannot be reused for "${id}".`);
          } else {
            seenProofPaths.add(proofNorm);
          }
          const rc = verifySlotReceipt(slot.proofPath, { requireBrowser: enforcePairs && proofLane === 'dom' });
          if (!rc.ok) {
            for (const f of rc.failures) {
              judgeFailures.push(`Direction "${id}" receipt check failed: ${f}`);
            }
          } else if (rc.receipt) {
            const targetNorm = normFilePath(rc.receipt.target);
            if (seenReceiptTargets.has(targetNorm)) {
              judgeFailures.push(`Duplicate receipt target "${rc.receipt.target}" reused across passing directions (slot "${id}").`);
            } else {
              seenReceiptTargets.add(targetNorm);
            }
            if (renderPaths.length && !renderPaths.some((rp) => receiptMatchesRenderPath(rc.receipt.target, rp))) {
              judgeFailures.push(`Direction "${id}" receipt target "${rc.receipt.target}" does not match any path in renderPaths.`);
            }
            if (proofLane === 'dom' && rc.receipt.mode === 'raster') {
              judgeFailures.push(`Direction "${id}" uses a flat raster receipt, but director proofLane is "dom".`);
            }
          }
          if (rc.warnings?.length) warnings.push(...rc.warnings.map((w) => `Direction "${id}": ${w}`));
        }
        const pairFailures = checkPairedViews(renderPaths, proofLane, skeletons, seenRenders, id, viewPairs,
          job.workflowVersion >= 11 ? slot.decisionPath : undefined);
        if (pairFailures.length) {
          allPassingHavePairedViews = false;
          (enforcePairs ? judgeFailures : warnings).push(...pairFailures);
        }
        passing.push(slot);
      } else {
        judgeFailures.push(`Direction "${id}" status must be "pass" or "drop" (got "${slot.status || 'missing'}").`);
      }
    }

    summary.passing = passing.length;
    summary.pairedViewsChecked = passing.length > 0 && allPassingHavePairedViews;
    summary.dropped = dropped.length;
    summary.allDropped = rawDirs.length > 0 && dropped.length === rawDirs.length;

    if (summary.allDropped) {
      judgeFailures.push('All directions dropped in Stage 6 — never pad with failing slots; escalate to human or restart Stage 5.');
    } else if (passing.length === 0) {
      judgeFailures.push('Zero directions passed Stage 6 — complete judging on pending slots or drop failing slots honestly.');
    } else if (passing.length < rawDirs.length) {
      warnings.push(`Presenting ${passing.length} of ${rawDirs.length} directions (${dropped.length} dropped honestly — never pad to 3).`);
    }

    if (passing.length > 0) {
      if (needsConcepts(job)) checkConceptContrasts(passing, fg.conceptContrasts, judgeFailures);
      if (job.workflowVersion >= 10 && needsConcepts(job)) checkFirstReads(fg, passing, judgeFailures, job.workflowVersion >= 12);
      const divRes = checkDivergence(job, { maxOverlap, directionsOverride: passing });
      pairs.push(...divRes.pairs);
      judgeFailures.push(...divRes.failures);
      warnings.push(...divRes.warnings);
    }
  }

  judgeFailures.push(...checkCanary(fg, 'finalGate', job, viewPairs));

  // Verdict parity
  const verdict = typeof fg.verdict === 'string' ? fg.verdict.trim().toLowerCase() : '';
  if (requireSelection) {
    if (verdict !== 'selected') {
      selectionFailures.push(`finalGate.verdict must be "selected" once owner selection is recorded (got "${fg.verdict || 'missing'}").`);
    }
  } else if (!['ready_for_selection', 'selected'].includes(verdict)) {
    judgeFailures.push(`finalGate.verdict must be "ready_for_selection" or "selected" (got "${fg.verdict || 'missing'}").`);
  }

  summary.judgePassed = judgeFailures.length === 0;

  // Selection validation (15-second Pick-or-Blend Board)
  const sel = fg.selection;
  const hasSelectionContent = sel && typeof sel === 'object' && !Array.isArray(sel) && (
    (typeof sel.by === 'string' && sel.by.trim().length > 0) ||
    (typeof sel.mode === 'string' && sel.mode.trim().length > 0) ||
    (Array.isArray(sel.selectedIds) && sel.selectedIds.length > 0) ||
    (typeof sel.userWords === 'string' && sel.userWords.trim().length > 0) ||
    (typeof sel.blendNotes === 'string' && sel.blendNotes.trim().length > 0)
  );

  if (requireSelection || verdict === 'selected' || hasSelectionContent) {
    const selStart = selectionFailures.length;
    if (!sel || typeof sel !== 'object' || Array.isArray(sel)) {
      selectionFailures.push('finalGate.selection object is required for owner Pick-or-Blend selection.');
    } else {
      const by = typeof sel.by === 'string' ? sel.by.trim().toLowerCase() : '';
      if (by !== 'user' && by !== 'owner') {
        selectionFailures.push(`finalGate.selection.by must be "user" or "owner" (got "${sel.by || 'missing'}").`);
      }
      const mode = typeof sel.mode === 'string' ? sel.mode.trim().toLowerCase() : '';
      if (mode !== 'pick' && mode !== 'blend') {
        selectionFailures.push(`finalGate.selection.mode must be "pick" or "blend" (got "${sel.mode || 'missing'}").`);
      }
      const passingIdSet = new Set(passing.map((s) => normId(s.id)));
      const rawSelected = Array.isArray(sel.selectedIds)
        ? sel.selectedIds.filter((x) => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim())
        : [];
      const distinctSelected = [...new Map(rawSelected.map((x) => [normId(x), x])).values()];
      if (distinctSelected.length === 0) {
        selectionFailures.push('finalGate.selection.selectedIds must name at least 1 passing direction ID.');
      } else {
        if (rawSelected.length !== distinctSelected.length) {
          selectionFailures.push('finalGate.selection.selectedIds cannot contain duplicates.');
        }
        for (const sid of distinctSelected) {
          if (!passingIdSet.has(normId(sid))) {
            selectionFailures.push(`Selected direction "${sid}" is not a passing slot in finalGate.directions.`);
          }
        }
        if (mode === 'pick' && distinctSelected.length !== 1) {
          selectionFailures.push(`Selection mode "pick" requires exactly 1 direction ID (got ${distinctSelected.length}).`);
        }
        if (mode === 'blend' && distinctSelected.length < 2) {
          selectionFailures.push(`Selection mode "blend" requires at least 2 passing direction IDs (got ${distinctSelected.length}).`);
        }
      }
      if (mode === 'blend') {
        const blendNotes = typeof sel.blendNotes === 'string' ? sel.blendNotes.trim() : '';
        if (blendNotes.length < 10 || isBoilerplateTell(blendNotes)) {
          selectionFailures.push('Selection mode "blend" requires concrete blendNotes (>=10 chars) describing what to combine.');
        }
      }
      const userWords = typeof sel.userWords === 'string' ? sel.userWords.trim() : '';
      if (userWords.length < 4) {
        selectionFailures.push('finalGate.selection.userWords must record the owner/user words (>=4 chars).');
      }
      summary.selected = selectionFailures.length === selStart && verdict === 'selected';
    }
  }

  const failures = [...judgeFailures, ...selectionFailures];
  return {
    ok: failures.length === 0,
    stage: 'final-gate',
    summary,
    pairs,
    judgeFailures,
    selectionFailures,
    failures,
    warnings,
  };
}
