/**
 * Field Director registry, blind context firewall packet builder, tally gate,
 * and deterministic next-step state machine for Mira's fortified workflow.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './evidence.mjs';
import { DIRECTORS, assessBriefClarity, classifyBrief, routeDirector } from './routing.cjs';
import {
  NON_NEGOTIABLE_BANNED_FLAGS,
  createGateLookup,
  isSelfReviewer,
  needsPolish,
} from './gates.mjs';
import { getResearchProfile } from './research-profiles.mjs';
import { checkConcepts, needsConcepts } from './concepts.mjs';
import { checkDivergence, hasPopulatedDirections } from './divergence.mjs';
import { checkCanary } from './decoy-pool.mjs';
import { MAX_POLISH_PASSES } from './craft-polish.mjs';

export const DIRECTORS_DIR = path.join(REPO_ROOT, 'directors');

const KEEP_KINDS = new Set(['fact', 'asset', 'proof_order', 'constraint']);
const KILL_SCOPES = new Set(['slop_ban', 'restart_probe']);
const MAX_ALLOWED_RESTARTS = 2;
const BOILERPLATE_TELL = /^(?:(?:i|we|there|were|been|have|has|did|can|cannot|could|would|see|find|detect|spot|anything|anywhere|error|errors|flaw|flaws|no|none|n\/a|na|nothing|zero|not|any|ai|generated|slop|tell|tells|issue|issues|problem|problems|defect|defects|visible|obvious|clear|noticeable|apparent|evident|major|minor|real|all|this|it|everything|looks?|look|is|are|was|seems?|appears?|very|really|honestly|overall|pretty|quite|so|far|good|great|clean|fine|nice|solid|okay|ok|found|here|detected|seen|spotted|wrong|bad|to|me|us|report|at|for|now)\b\s*)+$/i;

export const BENCHMARK_KEYS = [
  'understanding',
  'peopleProblem',
  'nextDecision',
  'sources',
  'competitors',
  'modernReferences',
  'thesis',
  'paletteOrigin',
  'placeCheck',
  'toolCheck',
  'domainCheck',
  'unfamiliarResearch',
];

export function normId(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    : '';
}

export function normProbePath(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().replace(/\\/g, '/').replace(/\/+/g, '/');
  if (!trimmed) return '';
  return process.platform === 'win32' ? trimmed.toLowerCase() : trimmed;
}

export function canonicalModelFamily(value) {
  const s = typeof value === 'string'
    ? value.normalize('NFKC').toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').trim()
    : '';
  if (!s) return '';
  if (/\b(claude|anthropic|sonnet|opus|haiku|fable)\b/.test(s)) return 'claude';
  if (/\b(gemini|google|neon|carbon|helium|hydrogen)\b/.test(s)) return 'gemini';
  if (/\b(gpt|chatgpt|openai|codex|astra|sol|terra|luna|o\s*[134])\b/.test(s)) return 'openai';
  if (/\b(grok|xai)\b/.test(s)) return 'grok';
  if (/\b(llama|meta)\b/.test(s)) return 'llama';
  if (/\b(qwen|alibaba)\b/.test(s)) return 'qwen';
  if (/\b(deepseek)\b/.test(s)) return 'deepseek';
  if (/\b(mistral)\b/.test(s)) return 'mistral';
  return s.replace(/[\d._-]+.*$/, '').replace(/[^\p{L}]+/gu, '') || normId(s);
}

export function isBoilerplateTell(text) {
  const cleaned = String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s/]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return !cleaned || BOILERPLATE_TELL.test(cleaned);
}

export function resolveScope(job) {
  const raw = job?.scope ?? job?.triage ?? job?.direction?.triage ?? 'heavy';
  return String(raw).trim().toLowerCase();
}

function validStringList(items, { minCount, minLen, distinct = false, rejectBoilerplate = false }) {
  if (!Array.isArray(items)) return { ok: false, count: 0, values: [] };
  const cleaned = items
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length >= minLen && (!rejectBoilerplate || !isBoilerplateTell(item)));
  const values = distinct
    ? [...new Map(cleaned.map((item) => [item.toLowerCase(), item])).values()]
    : cleaned;
  return { ok: values.length >= minCount, count: values.length, values };
}

function blockingIntakeGaps(job) {
  const gaps = job?.direction?.intake?.blockingGaps;
  if (!Array.isArray(gaps)) return [];
  return gaps.filter((item) => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim());
}

export function listDirectors(directorsDir = DIRECTORS_DIR) {
  if (!fs.existsSync(directorsDir)) return [];
  return fs.readdirSync(directorsDir)
    .filter((f) => f.endsWith('.md') && f !== 'CONTEXT.md' && !f.startsWith('_'))
    .sort()
    .map((f) => {
      const id = f.replace(/\.md$/, '');
      const meta = DIRECTORS[id];
      const full = path.join(directorsDir, f);
      const raw = fs.readFileSync(full, 'utf8').trim();
      const lines = raw.split(/\r?\n/).length;
      const heading = raw.split(/\r?\n/).find((l) => l.startsWith('# ')) || id;
      return {
        ...(meta || { id, label: heading.replace(/^#\s+/, ''), file: `directors/${f}`, proofLane: 'dom', loadsCards: [] }),
        title: heading.replace(/^#\s+/, ''),
        lines,
        chars: raw.length,
      };
    });
}

export function loadDirectorCard(id, directorsDir = DIRECTORS_DIR) {
  const key = String(id || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(DIRECTORS, key)) {
    throw new Error(`Unknown director id "${id}". Expected one of: ${Object.keys(DIRECTORS).join(', ')}.`);
  }
  const full = path.join(directorsDir, `${key}.md`);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing director card file: ${full}`);
  }
  const content = fs.readFileSync(full, 'utf8').trim().replace('[Shared tally rules](CONTEXT.md#tally-rules)', () => {
    const guide = fs.readFileSync(path.join(directorsDir, 'CONTEXT.md'), 'utf8');
    const rules = guide.split(/^## Tally Rules\s*$/m)[1]?.split(/^## /m)[0].trim();
    if (!rules) throw new Error('Missing shared director tally rules.');
    return rules;
  });
  return { ...DIRECTORS[key], content };
}

export function routeJob(job) {
  const brief = typeof job.brief === 'string' ? job.brief : '';
  const industry = job.industry || job.direction?.industry || '';
  const medium = job.director?.id || job.medium || '';
  return { brief, route: routeDirector(brief, { industry, medium }) };
}

export function packetContext(safeJob, directorsDir, includeOutputs = false) {
  const { brief, route: directorRoute } = routeJob(safeJob);
  const card = loadDirectorCard(directorRoute.id, directorsDir);
  const plan = classifyBrief(brief, directorRoute.industry);
  return {
    brief,
    scope: resolveScope(safeJob),
    mode: safeJob.mode || plan.mode,
    industry: directorRoute.industry,
    medium: directorRoute.id,
    director: {
      id: directorRoute.id,
      file: directorRoute.file,
      ...(includeOutputs && directorRoute.outputs && { outputs: directorRoute.outputs }),
      label: directorRoute.label,
      proofLane: directorRoute.proofLane,
      loadsCards: [...directorRoute.loadsCards],
      cardText: safeJob.workflowVersion >= 7 && !includeOutputs && !needsTally(safeJob)
        ? card.content.split(/^## Tally Rules\s*$/m)[0].trimEnd() : card.content,
      overlay: safeJob.director?.overlay ? structuredClone(safeJob.director.overlay) : null,
    },
  };
}

// Only fields shared by the two blind reviews may cross this boundary.
export function blindPacketBase(safeJob, directorsDir, includeOutputs = false) {
  const d = safeJob.direction && typeof safeJob.direction === 'object' ? safeJob.direction : {};

  const benchmarkPacket = {};
  for (const key of BENCHMARK_KEYS) {
    if (needsConcepts(safeJob) && (key === 'thesis' || key === 'paletteOrigin')) continue;
    if (d[key] !== undefined) benchmarkPacket[key] = structuredClone(d[key]);
  }

  return {
    ...packetContext(safeJob, directorsDir, includeOutputs),
    coreBans: [...NON_NEGOTIABLE_BANNED_FLAGS],
    intake: d.intake ? structuredClone(d.intake) : null,
    benchmarkPacket,
  };
}

export function buildDirectorPacket(job, { directorsDir = DIRECTORS_DIR } = {}) {
  const safeJob = job && typeof job === 'object' ? job : {};
  const probeIn = safeJob.director?.probe && typeof safeJob.director.probe === 'object'
    ? safeJob.director.probe
    : {};
  // An empty packet also previews specialist checklists during intake.
  if (needsConcepts(safeJob) && (probeIn.path || probeIn.screenshots)) {
    const check = checkConcepts(safeJob);
    if (!check.ok) throw new Error(`Pass check-concepts before the probe. ${check.failures.join(' ')}`);
  }

  return {
    ...blindPacketBase(safeJob, directorsDir, true),
    probe: {
      path: typeof probeIn.path === 'string' ? probeIn.path : '',
      screenshots: probeIn.screenshots ? structuredClone(probeIn.screenshots) : null,
    },
    requiredTallyFields: [
      'probePath',
      'reviewer',
      'modelFamily',
      'independentContext',
      'blindFirewallConfirmed',
      'prescanPassed',
      ...(safeJob.workflowVersion >= 6 ? [] : ['canaryChecked', 'canaryPassedDecoy']),
      'aiTells',
      'items',
      'verdict',
    ],
    firewall: {
      blind: true,
      strippedFields: [
        'creation.roughs',
        'creation.directionChallenge',
        'creation.author',
        'creation.slopFlags',
        'review',
      ],
    },
  };
}

export function needsTally(job) {
  if (resolveScope(job) === 'tweak') return false;
  return (job.workflowVersion ?? 0) < 6 || job.director?.probe !== undefined || job.director?.tally !== undefined;
}

function requiresOverlay(job, scope) {
  const industry = String(job.industry || job.direction?.industry || '').trim().toLowerCase();
  return scope === 'heavy' || industry === 'unfamiliar' ||
    (job.workflowVersion >= 6 && getResearchProfile(industry).id === 'unfamiliar');
}

export function directorIssues(job, directorsDir = DIRECTORS_DIR) {
  const failures = [];
  const dirObj = job.director;
  if (!dirObj || typeof dirObj !== 'object' || Array.isArray(dirObj)) {
    return ['Missing job.director object.'];
  }

  const directorId = String(dirObj.id || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(DIRECTORS, directorId)) {
    failures.push(`Invalid director.id "${dirObj.id || ''}" (expected one of: ${Object.keys(DIRECTORS).join(', ')}).`);
  } else if (!fs.existsSync(path.join(directorsDir, `${directorId}.md`))) {
    failures.push(`Director card file missing: directors/${directorId}.md.`);
  }

  const scope = resolveScope(job);
  const overlay = dirObj.overlay;
  if (requiresOverlay(job, scope)) {
    if (!overlay || typeof overlay !== 'object' || Array.isArray(overlay)) {
      failures.push('Dynamic Niche Overlay (director.overlay) is required on heavy and unfamiliar-domain jobs.');
    } else {
      if (typeof overlay.niche !== 'string' || overlay.niche.trim().length < 3) {
        failures.push('director.overlay.niche must name the sub-niche (>=3 chars).');
      }
      if (!validStringList(overlay.leadersCited, { minCount: 3, minLen: 6, distinct: true }).ok) {
        failures.push('director.overlay.leadersCited requires >=3 distinct real leaders (>=6 chars each).');
      }
      if (!validStringList(overlay.nicheLaws, { minCount: 3, minLen: 12, distinct: true }).ok) {
        failures.push('director.overlay.nicheLaws requires >=3 distinct concrete laws (>=12 chars each).');
      }
      if (!validStringList(overlay.nicheSlopTells, { minCount: 3, minLen: 10, distinct: true }).ok) {
        failures.push('director.overlay.nicheSlopTells requires >=3 distinct visible slop tells (>=10 chars each).');
      }
      if (!validStringList(overlay.mustCarryFacts, { minCount: 1, minLen: 6, distinct: true }).ok) {
        failures.push('director.overlay.mustCarryFacts requires >=1 mandatory domain fact (>=6 chars).');
      }
    }
  }
  return failures;
}

export function checkTally(job, { directorsDir = DIRECTORS_DIR } = {}) {
  const failures = [];
  const warnings = [];
  const summary = { keep: 0, fix: 0, kill: 0, unresolvedRestarts: 0 };

  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    return { ok: false, stage: 'tally', directorId: null, summary, failures: ['Job must be a valid JSON object.'], warnings };
  }

  failures.push(...directorIssues(job, directorsDir));
  const dirObj = job.director;
  const directorId = String(dirObj?.id || '').trim().toLowerCase();
  if (!dirObj || typeof dirObj !== 'object' || Array.isArray(dirObj)) {
    return { ok: false, stage: 'tally', directorId: null, summary, failures, warnings };
  }
  const scope = resolveScope(job);
  if (needsConcepts(job)) failures.push(...checkConcepts(job).failures);
  const probe = dirObj.probe;
  if (!probe || typeof probe !== 'object' || Array.isArray(probe)) {
    failures.push('Missing or invalid director.probe object.');
  } else {
    if (scope !== 'tweak' && (typeof probe.path !== 'string' || !probe.path.trim())) {
      failures.push('director.probe.path is required before running check-tally.');
    } else if (job.workflowVersion >= 5 && scope !== 'tweak' &&
        (!path.isAbsolute(probe.path) || !fs.existsSync(probe.path))) {
      failures.push('director.probe.path must point to an existing absolute path.');
    }
    const maxRestarts = probe.maxRestarts === undefined ? 1 : probe.maxRestarts;
    const restartsUsed = probe.restartsUsed === undefined ? 0 : probe.restartsUsed;
    if (!Number.isInteger(maxRestarts) || maxRestarts < 0 || maxRestarts > MAX_ALLOWED_RESTARTS) {
      failures.push(`director.probe.maxRestarts must be an integer between 0 and ${MAX_ALLOWED_RESTARTS}.`);
    }
    if (!Number.isInteger(restartsUsed) || restartsUsed < 0) {
      failures.push('director.probe.restartsUsed must be a non-negative integer.');
    } else if (Number.isInteger(maxRestarts) && maxRestarts >= 0 && restartsUsed > maxRestarts) {
      failures.push('Probe restart cap exceeded — escalate to user before retrying.');
    }
  }

  const tally = dirObj.tally;
  if (!tally || typeof tally !== 'object' || Array.isArray(tally)) {
    failures.push('Missing director.tally object.');
    return { ok: false, stage: 'tally', directorId: directorId || null, summary, failures, warnings };
  }

  if (scope !== 'tweak') {
    const probeNorm = probe && typeof probe === 'object' && !Array.isArray(probe) ? normProbePath(probe.path) : '';
    const tallyProbeNorm = normProbePath(tally.probePath);
    if (!tallyProbeNorm) {
      failures.push('director.tally.probePath is required and must match director.probe.path.');
    } else if (probeNorm && tallyProbeNorm !== probeNorm) {
      failures.push('director.tally.probePath does not match current director.probe.path — re-run Field Director tally on the new probe.');
    }
  }

  const authorNorm = normId(job.creation?.author);
  const reviewerNorm = normId(tally.reviewer);
  if (typeof tally.reviewer !== 'string' || !tally.reviewer.trim() || !reviewerNorm) {
    failures.push('Missing director.tally.reviewer identifier.');
  } else if (isSelfReviewer(tally.reviewer) || (authorNorm && reviewerNorm === authorNorm)) {
    failures.push(`Field Director ("${tally.reviewer}") cannot be the builder or Mira (author: "${job.creation?.author || 'unspecified'}").`);
  }

  if (tally.independentContext !== true) {
    failures.push('director.tally.independentContext must be true (fresh context with no builder history).');
  }
  if (tally.blindFirewallConfirmed !== true) {
    failures.push('director.tally.blindFirewallConfirmed must be true (use director-packet to strip build reasoning).');
  }

  const directorFamily = canonicalModelFamily(tally.modelFamily);
  const authorFamily = canonicalModelFamily(job.creation?.authorModelFamily);
  if (typeof job.creation?.authorModelFamily !== 'string' || job.creation.authorModelFamily.trim().length < 2 || !authorFamily) {
    failures.push('creation.authorModelFamily must name the builder model family (>=2 chars) to enforce cross-model review.');
  }
  if (typeof tally.modelFamily !== 'string' || tally.modelFamily.trim().length < 2 || !directorFamily) {
    failures.push('director.tally.modelFamily must name the Field Director model family (>=2 chars).');
  } else if (authorFamily && directorFamily === authorFamily) {
    failures.push(`director.tally.modelFamily ("${tally.modelFamily}") must differ from creation.authorModelFamily ("${job.creation.authorModelFamily}").`);
  }

  if (tally.prescanPassed !== true) {
    failures.push('director.tally.prescanPassed must be true (run deterministic pre-scan before visual judgment).');
  }
  failures.push(...checkCanary(tally, 'director.tally', job));

  const aiTells = validStringList(tally.aiTells, { minCount: 3, minLen: 12, distinct: true, rejectBoilerplate: true });
  if (!aiTells.ok) {
    failures.push('director.tally.aiTells requires >=3 distinct concrete AI-made tells (>=12 chars each, no boilerplate like "none" or "looks good").');
  }

  const items = tally.items;
  if (!Array.isArray(items) || items.length < 1) {
    failures.push('director.tally.items must be a non-empty array of keep / fix / kill entries.');
  } else {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        failures.push(`director.tally.items[${i}] must be an object.`);
        continue;
      }
      const verdict = String(item.verdict || '').trim().toLowerCase();
      if (!['keep', 'fix', 'kill'].includes(verdict)) {
        failures.push(`director.tally.items[${i}].verdict must be "keep", "fix", or "kill".`);
        continue;
      }
      if (typeof item.locus !== 'string' || item.locus.trim().length < 3) {
        failures.push(`director.tally.items[${i}].locus must identify the visible region or element (>=3 chars).`);
      }
      if (typeof item.evidence !== 'string' || item.evidence.trim().length < 10) {
        failures.push(`director.tally.items[${i}].evidence must provide concrete proof (>=10 chars).`);
      }
      if (item.locksLayout !== undefined && item.locksLayout !== false) {
        failures.push(`director.tally.items[${i}] cannot set locksLayout — tally protects facts, assets, proof order, or constraints, never layout geometry.`);
      }
      if (verdict === 'keep') {
        summary.keep++;
        if (!KEEP_KINDS.has(item.kind)) {
          failures.push(`director.tally.items[${i}].kind must be "fact", "asset", "proof_order", or "constraint" (layout cannot be locked).`);
        }
      } else if (verdict === 'fix') {
        summary.fix++;
        if (typeof item.check !== 'string' || item.check.trim().length < 8) {
          failures.push(`director.tally.items[${i}].check must state an observable verification check (>=8 chars).`);
        }
      } else {
        summary.kill++;
        if (typeof item.banRule !== 'string' || item.banRule.trim().length < 8) {
          failures.push(`director.tally.items[${i}].banRule must state the banned slop rule (>=8 chars).`);
        }
        if (!KILL_SCOPES.has(item.scope)) {
          failures.push(`director.tally.items[${i}].scope must be "slop_ban" or "restart_probe".`);
        } else if (item.scope === 'restart_probe' && item.resolved !== true) {
          summary.unresolvedRestarts++;
          failures.push('Unresolved restart_probe kill item — restart Stage 3 probe instead of patching slop.');
        }
      }
    }
    if (summary.keep < 1) {
      failures.push('director.tally.items must include at least 1 KEEP item protecting verified facts, assets, proof order, or constraints.');
    }
  }

  if (tally.verdict === 'restart_probe') {
    failures.push('Tally verdict is restart_probe — discard probe and restart Stage 3 (do not patch slop).');
  } else if (tally.verdict !== 'proceed') {
    failures.push('director.tally.verdict must be "proceed" after resolving blocking items.');
  }

  return {
    ok: failures.length === 0,
    stage: 'tally',
    directorId: directorId || null,
    summary,
    failures,
    warnings,
  };
}

export function computeNextStep(job, { evidenceDir, requirePolish, directorsDir = DIRECTORS_DIR } = {}) {
  const safeJob = job && typeof job === 'object' ? job : {};
  const brief = typeof safeJob.brief === 'string' ? safeJob.brief : '';
  const clarity = assessBriefClarity(brief);
  const scope = resolveScope(safeJob);
  const polishRequired = needsPolish(safeJob, requirePolish);
  const polishFlag = polishRequired ? ' --require-polish' : '';
  const director = routeDirector(brief, {
    industry: safeJob.industry || safeJob.direction?.industry || '',
    medium: safeJob.director?.id || safeJob.medium || '',
  });
  const base = { scope, medium: director.id, director: director.file, proofLane: director.proofLane };
  const views = {
    dom: '390px mobile and 1440px desktop renders',
    native: '320px and 390px native phone renders',
    raster: 'full-resolution artwork and its 390px thumbnail',
  }[director.proofLane];
  const gaps = blockingIntakeGaps(safeJob);

  if (!clarity.clear || gaps.length > 0) {
    return {
      ...base,
      state: 'BLOCKED_INTAKE',
      owner: 'human',
      action: 'Clarify the brief and resolve missing load-bearing intake facts before researching or designing.',
      command: 'node _tools/mira.mjs init-job "<clarified prompt>" --out <private-job.json> --force',
      requiredInputs: !clarity.clear ? clarity.missingQuestions : gaps,
      blockers: [
        ...(!clarity.clear ? [clarity.reason] : []),
        ...gaps.map((g) => `Blocking intake gap: ${g}`),
      ],
      hostHint: {
        multiAgent: 'Pause parallel workers until the human answers the missing facts.',
        singleAgent: 'Ask the human directly and update direction.intake before continuing.',
      },
    };
  }

  const gates = createGateLookup(safeJob, { evidenceDir, requirePolish, directorsDir });
  const dirRes = gates.direction();
  if (!dirRes.ok) {
    const action = scope === 'tweak' ? 'Describe the problem and exact defect. Justify one relevant lesson.'
      : scope === 'light' ? 'Verify primary sources, audit the existing system or benchmark two competitors, and justify two lessons.'
      : 'Complete the research required for this scope and pass check-direction.';
    return {
      ...base,
      state: 'DIRECTION_RESEARCH',
      owner: 'agent',
      action,
      command: 'node _tools/mira.mjs check-direction <private-job.json>',
      requiredInputs: scope === 'tweak' ? ['direction.peopleProblem', 'direction.defectScope', 'direction.appliedLessons']
        : ['direction.understanding', 'direction.sources',
          ...(scope === 'light' ? ['direction.existingSystemAudit or direction.competitors'] : []),
          'direction.appliedLessons',
          ...(requiresOverlay(safeJob, scope) ? ['director.overlay'] : [])],
      blockers: dirRes.failures,
      hostHint: {
        multiAgent: scope === 'heavy' ? 'Run research and live leader scraping in parallel, then merge into job.json.' : action,
        singleAgent: 'Record the required inputs in job.json and run check-direction before building.',
      },
    };
  }

  const independent = needsConcepts(safeJob);
  if (independent) {
    const concepts = checkConcepts(safeJob);
    if (safeJob.workflowVersion >= 9 && !concepts.ok && concepts.proposalId) return {
      ...base,
      state: 'INDEPENDENT_CONCEPTS',
      owner: 'agent',
      action: 'Have a fresh critic compare each proposal with the familiar solution and each pair with one another. ' +
        (safeJob.workflowVersion >= 11 ? 'Which mistake does the composition prevent? Reject it if the familiar solution works as well. ' : '') +
        'Rework only rejected ideas in isolation. Repeat the review after any rewrite.',
      command: 'node _tools/mira.mjs check-concepts <private-job.json>',
      requiredInputs: ['finalGate.proposalReview with contextId, current proposalId, pairs and originality [{id, original, evidence}]'],
      blockers: concepts.failures,
      hostHint: {
        multiAgent: 'Give the critic the brief and three proposals. Return a rejected idea only to its own worker.',
        singleAgent: 'Review all three in a fresh context. Keep each rewrite isolated.',
      },
    };
    if (!concepts.ok) return {
      ...base,
      state: 'INDEPENDENT_CONCEPTS',
      owner: 'agent',
      action: safeJob.workflowVersion >= 9
        ? 'Give the same neutral concept-packet to three isolated workers. On retry send it only to workers with failing concepts. Each privately explores three openings and returns one. Save the three ideas in finalGate.directions and run check-concepts.'
        : 'Send the same neutral concept-packet to three fresh contexts. ' +
          (safeJob.workflowVersion >= 7 ? 'Get one idea each. ' : 'Have an independent critic select one of three proposals per worker. ') +
          'Save three concepts in finalGate.directions. Run check-concepts, have a fresh critic compare all pairs in finalGate.proposalReview for the returned proposalId and recheck.',
      command: 'node _tools/mira.mjs concept-packet <private-job.json>',
      requiredInputs: ['Original brief', 'Supplied or verified locks only'],
      blockers: concepts.failures,
      hostHint: {
        multiAgent: 'One worker per direction. Do not assign brands, assets, visual systems, archetypes or experiences.',
        singleAgent: 'Use a fresh session per direction with only the same packet. Keep each response private until all three return.',
      },
    };
  }

  if (needsTally(safeJob)) {
    const tallyRes = checkTally(safeJob, { directorsDir });
    if (!tallyRes.ok) {
      const probeObj = safeJob.director?.probe && typeof safeJob.director.probe === 'object' && !Array.isArray(safeJob.director.probe)
        ? safeJob.director.probe
        : {};
      const probeNorm = normProbePath(probeObj.path);
      const tallyProbeNorm = normProbePath(safeJob.director?.tally?.probePath);
      const hasTallyItems = Array.isArray(safeJob.director?.tally?.items) && safeJob.director.tally.items.length > 0;
      const restartsUsed = Number.isInteger(probeObj.restartsUsed) ? probeObj.restartsUsed : 0;
      const maxRestarts = Number.isInteger(probeObj.maxRestarts) && probeObj.maxRestarts >= 0 && probeObj.maxRestarts <= MAX_ALLOWED_RESTARTS
        ? probeObj.maxRestarts
        : 1;
      const verdict = safeJob.director?.tally?.verdict;
      const isStaleTallyForNewProbe = Boolean(probeNorm && tallyProbeNorm !== probeNorm && (tallyProbeNorm || restartsUsed > 0));
      const needsRestart = !isStaleTallyForNewProbe && (verdict === 'restart_probe' || tallyRes.summary.unresolvedRestarts > 0);

      if (restartsUsed > maxRestarts || (needsRestart && restartsUsed >= maxRestarts)) {
        return {
          ...base,
          state: 'ESCALATE_HUMAN',
          owner: 'human',
          action: 'Probe restart cap reached after repeated slop verdicts. Escalate to the human for direction reset.',
          command: 'node _tools/mira.mjs check-tally <private-job.json>',
          requiredInputs: ['Human decision on direction, references, or constraints'],
          blockers: [`Restart cap reached (${restartsUsed}/${maxRestarts}).`, ...tallyRes.failures],
          hostHint: {
            multiAgent: 'Stop all retries and present the probe and tally findings to the human.',
            singleAgent: 'Do not retry automatically; show the blocker and ask the human how to proceed.',
          },
        };
      }

      if (needsRestart) {
        return {
          ...base,
          state: 'DIAGNOSTIC_PROBE',
          owner: 'agent',
          action: 'Discard the rejected probe, increment director.probe.restartsUsed, save the new director.probe.path, reset director.tally.verdict to "pending" (and clear old items), then emit a new director-packet.',
          command: 'node _tools/mira.mjs director-packet <private-job.json>',
          requiredInputs: ['new director.probe.path', 'incremented director.probe.restartsUsed', 'director.overlay'],
          blockers: ['Previous probe failed with restart_probe; build a fresh probe before re-tallying.'],
          hostHint: {
            multiAgent: 'Have the builder agent create a fresh disposable probe comp, then hand off via director-packet.',
            singleAgent: 'Build a fresh comp, update director.probe.path, clear old tally state, run director-packet, and reset context.',
          },
        };
      }

      if (!probeNorm && !hasTallyItems) {
        return {
          ...base,
          state: 'DIAGNOSTIC_PROBE',
          owner: 'agent',
          action: 'Build or capture the probe artifact, record director.probe.path, then emit a blind packet for the Field Director.',
          command: 'node _tools/mira.mjs director-packet <private-job.json>',
          requiredInputs: ['director.probe.path', 'director.overlay'],
          blockers: ['Stage 3 diagnostic probe has not been recorded yet.'],
          hostHint: {
            multiAgent: 'Have the builder agent create only the disposable probe comp, then hand off via director-packet.',
            singleAgent: 'Build only the first comp, save director.probe.path, run director-packet, and reset context.',
          },
        };
      }

      return {
        ...base,
        state: 'DIRECTOR_TALLY',
        owner: 'independent-director',
        action: 'Run an independent Field Director audit from the blind packet and pass check-tally.',
        command: 'node _tools/mira.mjs check-tally <private-job.json>',
        requiredInputs: ['director-packet JSON', 'director.tally.probePath', 'director.tally (reviewer, modelFamily, aiTells, items, verdict)'],
        blockers: tallyRes.failures,
        hostHint: {
          multiAgent: 'Invoke a fresh subagent on a different model family with ONLY the director-packet output.',
          singleAgent: 'Start a fresh turn/session or compact context, load ONLY the director-packet JSON, and record tally.',
        },
      };
    }
  }

  if (scope === 'heavy') {
    const hasStage5Attempt =
      (independent
        ? safeJob.finalGate.directions.some(d => d.skeletonPath || d.renderPaths?.length || ['pass', 'drop'].includes(d.status))
        : hasPopulatedDirections(safeJob.finalGate?.directions)) ||
      (Array.isArray(safeJob.creation?.roughs) && safeJob.creation.roughs.some((r) => typeof r?.skeletonPath === 'string' && r.skeletonPath.trim().length > 0)) ||
      Boolean(safeJob.creation?.receiptPath);

    if (!hasStage5Attempt) {
      return {
        ...base,
        state: 'ANCHOR_BREAK_AND_CREATE',
        owner: 'agent',
        action: independent
          ? 'Continue each worker’s own concept with verified constraints and plan matching imagery across all views. ' +
            (safeJob.workflowVersion >= 11 && director.proofLane !== 'raster'
              ? 'Add a changed-choice PNG at the smaller opening size to renderPaths and identify it as decisionPath. For static work explain why in staticReason. ' : '') +
            'Build three isolated comps, then run check-divergence and final-gate-packet.'
          : 'Build 1-3 isolated divergent comps into finalGate.directions, then run check-divergence and final-gate-packet.',
        command: 'node _tools/mira.mjs check-divergence <private-job.json>',
        requiredInputs: ['finalGate.directions (1-3 comps with distinct archetypes, skeletonPath, renderPaths, proofPath, thesis/bestFor/biggestRisk, retainedKeeps for recorded KEEP items)'],
        blockers: ['Stage 5 isolated comps have not been built yet.'],
        hostHint: independent ? {
          multiAgent: 'Return each worker only its own proposal and the verified constraints. No shared invented assets or geometry.',
          singleAgent: 'Resume each separate context with its own proposal, verified constraints and bans.',
        } : {
          multiAgent: 'Spawn 3 isolated workers in parallel, one per archetype, without passing Stage 3 layout code.',
          singleAgent: 'Draft A, B, and C separately from the benchmark and tally rules without reusing probe markup.',
        },
      };
    }

    const pairedFlag = polishRequired ? ' --require-paired-views' : '';
    const fgRes = gates.final();
    if (fgRes.summary.retryCapExceeded || fgRes.summary.allDropped) {
      return {
        ...base,
        state: 'ESCALATE_HUMAN',
        owner: 'human',
        action: fgRes.summary.allDropped
          ? 'All Stage 6 directions dropped — escalate to the human before building or restarting Stage 5.'
          : 'Stage 6 polish retry cap exceeded — escalate to the human or drop the failing direction slot.',
        command: `node _tools/mira.mjs check-final-gate <private-job.json>${pairedFlag}`,
        requiredInputs: ['Human decision on resetting Stage 5 directions or dropping failing slot(s)'],
        blockers: fgRes.failures,
        hostHint: {
          multiAgent: 'Stop polish retries and escalate the Stage 6 report to the human.',
          singleAgent: 'Do not retry automatically; show the Stage 6 blockers and ask the human how to proceed.',
        },
      };
    }
    const verdict = String(safeJob.finalGate?.verdict || '').trim().toLowerCase();
    if (!fgRes.summary.judgePassed || !['ready_for_selection', 'selected'].includes(verdict)) {
      // The blind judge cannot repair missing or duplicate owner-facing descriptions.
      const drafts = safeJob.workflowVersion >= 8 && checkDivergence(safeJob);
      if (drafts && !drafts.ok) {
        return {
          ...base,
          state: 'ANCHOR_BREAK_AND_CREATE',
          owner: 'agent',
          action: 'Repair the drafts and owner descriptions before dispatching the blind judge.',
          command: 'node _tools/mira.mjs check-divergence <private-job.json>',
          requiredInputs: ['finalGate.directions'],
          blockers: drafts.failures,
          hostHint: {
            multiAgent: 'Return each draft to its own builder. Give the judge only the corrected blind packet and renders.',
            singleAgent: 'Correct the drafts, regenerate the blind packet and reset context before judging.',
          },
        };
      }
      return {
        ...base,
        state: 'FINAL_GATE',
        owner: 'independent-judge',
        action: 'Judge the real drafts blind with final-gate-packet. Reject mismatched or unconvincing product imagery.'
          + (safeJob.workflowVersion >= 10 ? ' Record firstRead for each passing direction, even if only one survives.' : '')
          + (polishRequired ? ` Inspect paired source PNGs for each comp (${views}).` : ''),
        command: `node _tools/mira.mjs check-final-gate <private-job.json>${pairedFlag}`,
        requiredInputs: ['final-gate-packet JSON', 'Paired renders and proof for each direction. Return independent verdicts and visible differences. Keep the pitch for the owner.'],
        blockers: fgRes.judgeFailures.length ? fgRes.judgeFailures : ['Set finalGate.verdict to ready_for_selection after judging.'],
        hostHint: {
          multiAgent: 'Dispatch a fresh judge separate from Stage 3 and Stage 4 with ONLY the final-gate-packet JSON and comp renders.',
          singleAgent: 'Reset context, load ONLY final-gate-packet JSON and comp renders, and record finalGate.',
        },
      };
    }

    if (!fgRes.ok) {
      return {
        ...base,
        state: 'AWAIT_USER_SELECTION',
        owner: 'human',
        action: 'Present the 15-second Pick-or-Blend Board (thesis, bestFor, biggestRisk) and record the human selection before full-building ONLY the winner.',
        command: `node _tools/mira.mjs check-final-gate <private-job.json> --require-selection${pairedFlag}`,
        requiredInputs: ['finalGate.selection (by, mode, selectedIds, userWords, blendNotes if blend)', 'finalGate.verdict: "selected"'],
        blockers: fgRes.selectionFailures,
        hostHint: {
          multiAgent: 'Wait for the human Pick-or-Blend decision before launching the full production build.',
          singleAgent: 'Present the vetted directions side-by-side and wait for the human decision before full-building.',
        },
      };
    }
  }

  const targets = safeJob.creation?.targetFiles;
  const hasTargets = (Array.isArray(targets) ? targets : [targets])
    .some((target) => typeof target === 'string' && target.trim());
  if (polishRequired && hasTargets) {
    const polishRes = gates.polish();
    if (!polishRes.ok) {
      if (polishRes.summary.passesUsed >= MAX_POLISH_PASSES) {
        return {
          ...base,
          state: 'ESCALATE_HUMAN',
          owner: 'human',
          action: `Winner polish failed after ${MAX_POLISH_PASSES} passes. Escalate the remaining blockers to the human.`,
          command: 'node _tools/mira.mjs check-polish <private-job.json>',
          requiredInputs: ['Human decision on the selected direction'],
          blockers: polishRes.failures,
          hostHint: {
            multiAgent: 'Stop winner polish retries and present the remaining blockers.',
            singleAgent: 'Stop winner polish retries and present the remaining blockers.',
          },
        };
      }
      return {
        ...base,
        state: 'WINNER_POLISH',
        owner: 'agent',
        action: `Inspect the main task and changed product views at 1x and 2x (${views}), fix visible defects from the 7-point craft checklist, recapture, and pass check-polish.`,
        command: 'node _tools/mira.mjs check-polish <private-job.json>',
        requiredInputs: [
          'polish-packet JSON',
          'creation.polish.artifactPath (absolute path to the built file in creation.targetFiles)',
          'creation.polish (passesUsed 1..2, inspectedViews, beforeArtifactSha256, afterArtifactSha256, 7-point checklist, defectsFound/cleanEvidence, keepsPreserved, verdict: "pass")',
        ],
        blockers: polishRes.failures,
        hostHint: {
          multiAgent: 'Run a dedicated visual polish pass inspecting both source PNGs against the 7-point checklist.',
          singleAgent: 'Open both rendered PNGs, fix every visual defect without changing the chosen direction, re-capture, and pass check-polish.',
        },
      };
    }
  }

  const createRes = gates.creation();
  if (!createRes.ok || (polishRequired && !hasTargets)) {
    const heavy = scope === 'heavy';
    const blend = heavy && String(safeJob.finalGate?.selection?.mode).trim().toLowerCase() === 'blend';
    const selection = blend ? 'selected blend using finalGate.selection.blendNotes' : 'selected winner';
    const inputs = blend ? ['finalGate.selection.selectedIds', 'finalGate.selection.blendNotes']
      : [heavy ? 'selected winner' : 'targeted edit'];
    return {
      ...base,
      state: heavy ? 'ANCHOR_BREAK_AND_CREATE' : 'APPLY_REPAIR',
      owner: 'agent',
      action: heavy
        ? (blend
          ? `Build only the ${selection}. Keep one base identity and name what each selected direction improves. Compare the same decision against the selected originals. For interactive work, replay a change and recovery. `
          : 'Build only the selected winner or blend. ') +
          'Keep verified facts and compare matching product views. Capture the changed web state in screenshots and polish.inspectedViews for each supported theme.' +
          (safeJob.workflowVersion >= 8 && director.proofLane === 'dom' ? ' Pair 390-task and 1440-task at the same decision and inspect both opening views.' : '')
        : 'Apply the surgical repair respecting locked KEEP truths and pass check-creation.',
      command: `node _tools/mira.mjs check-creation <private-job.json>${polishFlag}`,
      requiredInputs: [...inputs, 'creation.targetFiles', 'DESIGN.md & tokens', 'verification receipt'],
      blockers: polishRequired && !hasTargets
        ? ['Build the artifact and record creation.targetFiles before starting polish.']
        : createRes.failures,
      hostHint: {
        multiAgent: heavy
          ? `Have one builder complete the ${selection} and verify it.`
          : 'Run one focused builder pass and verify affected states.',
        singleAgent: heavy
          ? `Complete the ${selection}, verify it, and record its outputs in job.json.`
          : 'Apply the minimal fix, verify, and record outputs in job.json.',
      },
    };
  }

  const reviewRes = gates.review();
  if (!reviewRes.ok) {
    return {
      ...base,
      state: 'INDEPENDENT_REVIEW',
      owner: 'independent-reviewer',
      action: 'After the sealed cold read, compare the main task and detail at 1x and 2x. Record review.observations.imagery and the visual verdict. Block a change of medium or an unclear result.',
      command: `node _tools/mira.mjs check-review <private-job.json>${polishFlag}`,
      requiredInputs: ['review.proof', 'review.observations', 'review.keepSelectors', 'review.findings'],
      blockers: reviewRes.failures,
      hostHint: {
        multiAgent: 'Dispatch a fresh reviewer model separate from Stage 3 and Stage 4 to run cold read then verify.',
        singleAgent: 'Start a clean review session with only rendered screens, primary sources, and review.md.',
      },
    };
  }

  return {
    ...base,
    state: 'READY_TO_PRESENT',
    owner: 'human',
    action: 'All gates pass. Present the vetted output and record the owner verdict via calibrate-log (owner-only).',
    command: 'node _tools/mira.mjs check-learning',
    requiredInputs: [],
    blockers: [],
    hostHint: {
      multiAgent: 'Lead with finished screens first, honest limits, and trade-offs.',
      singleAgent: 'Present finished screens first, honest limits, and trade-offs.',
    },
  };
}
