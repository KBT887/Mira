#!/usr/bin/env node
/**
 * Mira CLI — portable design-agent engine for any human or LLM.
 *
 * Usage:
 *   node _tools/mira.mjs init-job "<prompt>" --out <private-job.json> --agent
 *   node _tools/mira.mjs view <private-file.json> <field.path> [field.path ...]
 *   node _tools/mira.mjs guide <direction|craft|review> <section> [section ...]
 *   node _tools/mira.mjs brief "<prompt>" [--stage direction|create|review] [--industry <name>] [--medium <id>] [--json]
 *   node _tools/mira.mjs director "<prompt>" [--industry <name>] [--medium <id>] [--json] | --list
 *   node _tools/mira.mjs director-packet <job.json> [--out <path-outside-repo.json>] [--force]
 *   node _tools/mira.mjs concept-packet <job.json> [--out <path-outside-repo.json>] [--force]
 *   node _tools/mira.mjs check-concepts <job.json>
 *   node _tools/mira.mjs check-tally <job.json>
 *   node _tools/mira.mjs check-divergence <job.json | png1 png2 ...> [--max-overlap 0.70]
 *   node _tools/mira.mjs verify-print <html-or-image> [--width 1080] [--height 1350] [--bleed 0] [--safe-margin 36] [--require-text "..."] [--job <job.json>] [--receipt <path-outside-repo.json>] [--force]
 *   node _tools/mira.mjs final-gate-packet <job.json> [--out <path-outside-repo.json>] [--force]
 *   node _tools/mira.mjs check-final-gate <job.json> [--require-selection] [--require-paired-views] [--max-overlap 0.70]
 *   node _tools/mira.mjs polish-packet <job.json> [--out <file>]
 *   node _tools/mira.mjs check-polish <job.json>
 *   node _tools/mira.mjs compose-sheet <left.png> <right.png> --out <sheet.png> [--gap <px>] [--padding <px>]
 *   node _tools/mira.mjs next <job.json> [--require-polish]
 *   node _tools/mira.mjs references "<prompt>" [--industry <name>] [--stack html|react] [--library-db <path>] [--ui-catalog <path>] [--open-ui <path>] [--design-md <path>] [--json]
 *   node _tools/mira.mjs benchmark <url1> [url2 ...] [--out <dir>]
 *   node _tools/mira.mjs init-job "<prompt>" [--industry <name>] [--medium <id>] [--out <path-outside-repo.json>] [--force]
 *   node _tools/mira.mjs verify <dir-or-url> [--browser] [--scheme <light|dark|both>] [--baseline <prior-receipt.json>] [--receipt <path>]
 *   node _tools/mira.mjs verify-receipt <receipt.json> [target]
 *   node _tools/mira.mjs lint-copy <target>
 *   node _tools/mira.mjs build-tokens|emit-design-md <palette.json> --out <directory>
 *   node _tools/mira.mjs cards
 *   node _tools/mira.mjs select --brief "..." [--stage direction|create|review] [--industry hospitality] [--topics research,logo] [--limit 15]
 *   node _tools/mira.mjs check-direction <job.json>
 *   node _tools/mira.mjs check-creation <job.json> [--require-polish]
 *   node _tools/mira.mjs review-proof <job.json>
 *   node _tools/mira.mjs check-review <job.json> [--require-polish]
 *   node _tools/mira.mjs check-learning [--strict-tests] [--ledger <path>]
 *   node _tools/mira.mjs log-learning <entry.json> [--strict-tests] [--ledger <path>]
 *   node _tools/mira.mjs calibrate-log <entry.json> [--calibration <path>] [--ledger <path>]
 *   node _tools/mira.mjs check-calibration [--calibration <path>] [--ledger <path>]
 *   node _tools/mira.mjs calibration-stats [--calibration <path>] [--ledger <path>] [--min-samples 3] [--threshold 0.60]
 *   node _tools/mira.mjs decoy-add <image> --decoy-dir <dir> --id <slug> --medium <id> --niche "<text>" --reason "<text>" --by <who> [--tags a,b] [--force]
 *   node _tools/mira.mjs decoy-list --decoy-dir <dir> [--medium <id>] [--niche "<text>"]
 *   node _tools/mira.mjs canary-prepare --decoy-dir <dir> --out <new-dir> [--medium <id>] [--niche "<text>"] [--decoy-count 1] [--leader <img>] [--seed <str>] <candidate1> [candidate2 ...]
 *   node _tools/mira.mjs canary-grade <run-dir>
 *   node _tools/mira.mjs promote-niche <job.json> --slug <slug> --by <who> --ledger-id <L-XX> [--calibration-id <CAL-XX>] [--dry-run] [--force]
 *   node _tools/mira.mjs validate [--strict]
 *   node _tools/mira.mjs stats
 *   node _tools/mira.mjs trace
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, validateEvidence, readJson } from './lib/evidence.mjs';
import { selectLessons } from './lib/select.mjs';
import { captureReviewProof, checkDirection, checkCreation, checkReview } from './lib/gates.mjs';
import { writeTraceIndex } from './lib/trace.mjs';
import { listCards, buildPortableBrief, buildAgentBrief, prepareJob } from './lib/brief.mjs';
import { agentProof } from './lib/agent-proof.mjs';
import { agentResearch } from './lib/agent-research.mjs';
import { agentNext, readGuide } from './lib/agent-guide.mjs';
import { assessBriefClarity, routeDirector } from './lib/routing.cjs';
import { listDirectors, loadDirectorCard, buildDirectorPacket, checkTally, computeNextStep } from './lib/director.mjs';
import { checkDivergence, compareSkeletons } from './lib/divergence.mjs';
import { buildConceptPacket, checkConcepts } from './lib/concepts.mjs';
import { verifyPrint, writePrintReceipt, verifyPrintReceipt } from './lib/print-verify.mjs';
import { buildFinalGatePacket, checkFinalGate } from './lib/final-gate.mjs';
import { buildPolishPacket, checkPolish, composeViewportSheet } from './lib/craft-polish.mjs';
import { validateLedger, appendLearningEntry, LEDGER_PATH } from './lib/learning-loop.mjs';
import { CALIBRATION_PATH, validateCalibration, appendCalibrationEntry, computeCalibrationStats } from './lib/calibration.mjs';
import { addDecoy, listDecoys, prepareCanaryLineup, gradeCanaryLineup } from './lib/decoy-pool.mjs';
import { promoteNicheOverlay, validatePromotedNiches } from './lib/niche-promote.mjs';

import { verifyStatic, verifyTarget, verifyReceipt, writeReceipt } from './lib/verify.mjs';
import { buildTokens, emitDesignMd } from './lib/tokens.mjs';
import { buildModernReferencePack } from './lib/reference-sources.mjs';
import { benchmarkSites } from './lib/scrape-benchmark.mjs';

function parseFlags(argv) {
  const flags = Object.create(null);
  const missingValueFlags = new Set();
  const invalidBoolFlags = new Map();
  const pos = [];
  const boolFlags = new Set(['agent', 'force', 'browser', 'strict-tests', 'list', 'json', 'require-selection', 'require-polish', 'require-paired-views', 'dry-run']);
  const arrayFlags = new Set(['require-text', 'leader']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        const k = a.slice(2, eq);
        const v = a.slice(eq + 1);
        if (boolFlags.has(k)) {
          const low = v.trim().toLowerCase();
          if (low === 'true' || low === '1') {
            flags[k] = true;
          } else if (low === 'false' || low === '0') {
            flags[k] = false;
          } else {
            flags[k] = v;
            invalidBoolFlags.set(k, v);
          }
          continue;
        }
        if (arrayFlags.has(k)) {
          if (!Array.isArray(flags[k])) flags[k] = [];
          flags[k].push(v);
        } else {
          flags[k] = v;
        }
        if (v === '') missingValueFlags.add(k);
        continue;
      }
      const k = a.slice(2);
      const next = argv[i + 1];
      if (boolFlags.has(k)) {
        if (k === 'agent' && /^(true|false|1|0)$/i.test(next)) {
          flags[k] = /^(true|1)$/i.test(next);
          i++;
        } else flags[k] = true;
      } else if (!next || next.startsWith('--')) {
        flags[k] = true;
        missingValueFlags.add(k);
      } else if (arrayFlags.has(k)) {
        if (!Array.isArray(flags[k])) flags[k] = [];
        flags[k].push(next);
        i++;
      } else {
        flags[k] = next;
        i++;
      }
    } else {
      pos.push(a);
    }
  }
  return { flags, missingValueFlags, invalidBoolFlags, pos };
}

function assertFlags(flags, missingValueFlags, { allowed, valueRequired = [] }) {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(flags)) {
    if (!allowedSet.has(key)) {
      throw new Error(`Unknown option: --${key}`);
    }
    if (invalidBoolFlags.has(key)) {
      throw new Error(`Invalid boolean value for --${key}: ${invalidBoolFlags.get(key)}`);
    }
  }
  for (const key of valueRequired) {
    const v = flags[key];
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      if (missingValueFlags.has(key) || v.some((x) => typeof x !== 'string' || !x.trim())) {
        throw new Error(`Missing value for --${key}`);
      }
    } else if (missingValueFlags.has(key) || v === true || v === '' || (typeof v === 'string' && !v.trim())) {
      throw new Error(`Missing value for --${key}`);
    }
  }
}

function parseFiniteFlag(flags, key, fallback) {
  if (flags[key] === undefined) return fallback;
  const n = Number(flags[key]);
  if (typeof flags[key] === 'boolean' || String(flags[key]).trim() === '' || !Number.isFinite(n)) {
    throw new Error(`Invalid numeric value for --${key}: ${flags[key]}`);
  }
  return n;
}

const [cmd, ...rest] = process.argv.slice(2);
const { flags, missingValueFlags, invalidBoolFlags, pos } = parseFlags(rest);
const agent = flags.agent === true;
if (invalidBoolFlags.has('agent')) usageExit('Invalid boolean value for --agent');
if (agent && !['brief', 'init-job', 'next', 'references', 'benchmark', 'verify', 'verify-print',
  'concept-packet', 'director-packet', 'final-gate-packet', 'polish-packet',
  'verify-receipt', 'check-learning', 'check-calibration'].includes(cmd)) usageExit('Unsupported --agent command.');
if (agent && flags.json) usageExit('Choose --agent or --json.');
if (agent && (cmd.endsWith('-packet') || ['init-job', 'references', 'benchmark'].includes(cmd)) &&
    (typeof flags.out !== 'string' || !flags.out.trim())) usageExit('Supply --out outside Mira for the full record.');
delete flags.agent;

// Keep the historically permissive CLI intact. An agent must not silently
// save a job, report or packet using an ignored or misspelled option.
if (agent) {
  const options = {
    'init-job': ['brief', 'industry', 'medium', 'out', 'force'],
    brief: ['brief', 'stage', 'industry', 'medium', 'topics', 'cards', 'limit'],
    references: ['brief', 'industry', 'stack', 'library-db', 'ui-catalog', 'open-ui', 'design-md', 'limit', 'out', 'force'],
    benchmark: ['out'],
    'verify-receipt': [],
    'check-learning': ['ledger', 'strict-tests'],
  }[cmd];
  if (options) {
    try {
      assertFlags(flags, missingValueFlags, {
        allowed: options, valueRequired: options.filter(k => k !== 'force' && k !== 'strict-tests'),
      });
    } catch (err) {
      usageExit(err.message);
    }
  }
}

if (cmd === 'guide') {
  try {
    assertFlags(flags, missingValueFlags, { allowed: [] });
    console.log(readGuide(pos[0], pos.slice(1)));
  } catch (err) {
    usageExit(err.message);
  }
  process.exit(0);
}

// Read only named fields. A typo must not accidentally dump the whole job.
if (cmd === 'view') {
  try {
    assertFlags(flags, missingValueFlags, { allowed: [] });
    if (pos.length < 2) usageExit('Supply a JSON file and at least one dot-separated field.');
    const record = requireJsonFile(pos[0], 'record');
    const fields = Object.create(null);
    for (const key of pos.slice(1)) {
      let value = record;
      for (const part of key.split('.')) {
        if (!part || !value || typeof value !== 'object' || !Object.hasOwn(value, part)) {
          throw new Error('Unknown field: ' + key);
        }
        value = value[part];
      }
      fields[key] = value;
    }
    console.log(JSON.stringify(fields));
  } catch (err) {
    usageExit(err instanceof SyntaxError ? 'Invalid record JSON.' : err.message);
  }
  process.exit(0);
}

function privateOutput(outPath, label) {
  const out = path.resolve(outPath);
  const parent = path.dirname(out);
  let ancestor = parent;
  while (!fs.existsSync(ancestor) && ancestor !== path.dirname(ancestor)) ancestor = path.dirname(ancestor);
  const inside = (file) => {
    const rel = path.relative(REPO_ROOT, file);
    return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
  };
  if (inside(out) || inside(fs.realpathSync(ancestor))) throw new Error(`Private ${label.toLowerCase()} files must stay outside Mira.`);
  const existing = fs.lstatSync(out, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink > 1)) throw new Error('Refusing to replace linked or non-file output.');
  return { out, existing };
}

function writeOutsideRepo(outPath, text, force = false, label = 'Output') {
  const { out, existing } = privateOutput(outPath, label);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, text, { flag: force === true && existing ? 'w' : 'wx' });
}

// Read local proof back from disk and check its source hashes before reporting
// success. A later handoff still needs its own check against the current build.
function savedAgentProof(report, saved) {
  const receipt = flags.receipt;
  if (!report.ok || !report.files?.length) return agentProof(report, { command: cmd, receipt });
  const verify = cmd === 'verify-print' ? verifyPrintReceipt : verifyReceipt;
  const checked = verify(saved.path, report.target);
  if (checked.ok && checked.receipt.receiptSha256 !== saved.receiptSha256) {
    throw new Error('Saved receipt changed during verification.');
  }
  return agentProof(checked, { command: 'verify-receipt', receipt });
}

if (!cmd || cmd === 'help' || cmd === '--help') {
  console.log('Agent start: init-job "<prompt>" --out <private-job.json> --agent | next <job> --agent | view <json> <field.path> ...');
  console.log('Usage: node _tools/mira.mjs <audit|perf|live|watch|compare|brief|guide|view|concept-packet|check-concepts|director|director-packet|check-tally|check-divergence|verify-print|final-gate-packet|check-final-gate|polish-packet|check-polish|compose-sheet|next|references|benchmark|init-job|cards|select|lint-copy|verify|verify-receipt|build-tokens|emit-design-md|check-direction|check-creation|review-proof|check-review|check-learning|log-learning|calibrate-log|check-calibration|calibration-stats|decoy-add|decoy-list|canary-prepare|canary-grade|promote-niche|validate|stats|trace> [options]');
  console.log(`
  polish-packet <job.json> [--out <file>]
  check-polish <job.json>
  compose-sheet <left.png> <right.png> --out <sheet.png> [--gap <px>] [--padding <px>]
  check-creation <job.json> [--require-polish]
  check-final-gate <job.json> [--require-selection] [--require-paired-views] [--max-overlap 0.70]
  verify <dir-or-url> [--browser] [--scheme <light|dark|both>] [--baseline <prior-receipt.json>] [--receipt <path>]`);
  process.exit(0);
}

const workflowCommand = ['audit', 'perf', 'live', 'watch', 'compare'].includes(cmd);
if (workflowCommand) {
  try {
    const [target] = pos;
    if (cmd === 'compare') {
      const { compare } = await import('./lib/compare.mjs');
      console.log(JSON.stringify(await compare(rest), null, 2));
    } else if (cmd === 'audit' || cmd === 'perf') {
      const { audit } = await import('./lib/audit.mjs');
      const out = flags.out ?? 'mira-audit';
      const result = await audit(target, out, cmd === 'perf');
      console.log(JSON.stringify(result, null, 2));
      if (cmd === 'audit') console.error('Report: ' + path.resolve(out, 'report.html'));
    } else {
      const { watch, live } = await import('./lib/workflow.mjs');
      if (cmd === 'live') await live(target, flags.out ?? 'mira-patch.css');
      else {
        watch(target);
        console.error('Checking saved source files. Press Ctrl+C to stop.');
      }
    }
  } catch (err) {
    console.error(err.message);
    process.exitCode = 2;
  }
} else if (cmd === 'references') {
  const prompt = flags.brief || pos.join(' ');
  const pack = buildModernReferencePack(prompt, {
    industry: flags.industry || '',
    stack: flags.stack || 'html',
    libraryDbPath: flags['library-db'] || process.env.MIRA_DESIGN_LIBRARY_DB || '',
    uiCatalogPath: flags['ui-catalog'] || process.env.MIRA_UI_LIBRARIES_PATH || '',
    openUiPath: flags['open-ui'] || process.env.MIRA_OPEN_UI_PATH || '',
    designMdPath: flags['design-md'] || process.env.MIRA_DESIGN_MD_PATH || '',
    limit: flags.limit ? Number(flags.limit) : 8,
  });
  if (agent) {
    try {
      writeOutsideRepo(flags.out, JSON.stringify(pack, null, 2) + '\n', flags.force, 'references');
      console.log(JSON.stringify({ out: flags.out, ...agentResearch(cmd, pack) }));
    } catch (err) {
      usageExit(err.message);
    }
  } else console.log(JSON.stringify(pack, null, 2));
  process.exit(0);
}

if (cmd === 'benchmark') {
  if (!pos.length) {
    console.error('Supply one or more live URLs: node _tools/mira.mjs benchmark <url1> [url2 ...] [--out <dir>]');
    process.exit(2);
  }
  const outDir = typeof flags.out === 'string' ? flags.out : '';
  if (agent) {
    try {
      privateOutput(path.join(outDir, 'benchmark.json'), 'benchmark');
      if (fs.existsSync(outDir) && fs.readdirSync(outDir).length) {
        usageExit('Choose a fresh private directory for this benchmark.');
      }
    } catch (err) {
      usageExit(err.message);
    }
  }
  const result = await benchmarkSites(pos, { outDir });
  console.log(agent ? JSON.stringify({ out: path.join(outDir, 'benchmark.json'), ...agentResearch(cmd, result) })
    : JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

if (['verify', 'verify-receipt', 'lint-copy', 'build-tokens', 'emit-design-md'].includes(cmd)) {
  let errorCode = 2;
  try {
    const [input, target] = pos;
    if (!input) throw new Error('Supply an input path or URL.');
    let result;
    if (cmd === 'verify') {
      assertFlags(flags, missingValueFlags, {
        allowed: ['browser', 'receipt', 'baseline', 'scheme'],
        valueRequired: ['receipt', 'baseline', 'scheme'],
      });
      requireExactPositionals(1, '<dir-or-url>');
      if (flags.scheme !== undefined && !['light', 'dark', 'both'].includes(flags.scheme)) {
        throw new Error('Invalid --scheme: expected light, dark, or both.');
      }
      if (flags.receipt && path.extname(flags.receipt) !== '.json') throw new Error('Use a .json receipt path.');
      if (agent && flags.receipt && privateOutput(flags.receipt, 'receipt').existing) {
        throw new Error('Receipt already exists. Choose a fresh file.');
      }
      const required = !!flags.browser || !!flags.scheme || !!flags.baseline || process.env.MIRA_REQUIRE_BROWSER === '1';
      errorCode = 1;
      result = await verifyTarget(input, { requireBrowser: required, skipBrowser: !required, baseline: flags.baseline, scheme: flags.scheme });
      if (flags.receipt) {
        const saved = writeReceipt(result, flags.receipt, { exclusive: agent });
        if (agent) reportCheck(savedAgentProof(result, saved));
      }
    } else if (cmd === 'verify-receipt') {
      if (agent && pos.length > 2) throw new Error('Supply a receipt and optionally a build.');
      let parsedKind = null;
      try {
        if (fs.existsSync(input)) {
          parsedKind = JSON.parse(fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, ''))?.kind || null;
        }
      } catch {}
      result = parsedKind === 'mira-print-receipt'
        ? verifyPrintReceipt(input, target)
        : verifyReceipt(input, target);
    } else if (cmd === 'lint-copy') {
      const { copyFindings: findings } = verifyStatic(input);
      result = { ok: !findings.some(f => f.severity === 'error'), findings };
    } else {
      const out = flags.out || flags['out-dir'];
      if (typeof out !== 'string') throw new Error('Supply --out <directory>.');
      const emit = cmd === 'build-tokens' ? buildTokens : emitDesignMd;
      result = { ok: true, ...emit(readJson(input), out) };
    }
    const display = agent ? agentProof(result, { command: cmd, receipt: cmd === 'verify-receipt' ? input : flags.receipt }) : result;
    console.log(JSON.stringify(display, null, agent ? 0 : 2));
    process.exitCode = result.ok ? 0 : 1;
  } catch (err) {
    console.error(err.message);
    process.exitCode = errorCode;
  }
} else if (cmd === 'cards') {
  console.log(JSON.stringify(listCards(), null, 2));
  process.exit(0);
}

if (process.exitCode !== undefined) process.exit(process.exitCode);

if (cmd === 'brief') {
  const prompt = flags.brief || pos.join(' ');
  const build = agent ? buildAgentBrief : buildPortableBrief;
  const res = build({
    brief: prompt,
    stage: flags.stage || 'direction',
    industry: flags.industry || '',
    medium: typeof flags.medium === 'string' ? flags.medium : '',
    topics: flags.topics ? String(flags.topics).split(',') : [],
    maxCards: flags.cards ? Number(flags.cards) : 2,
    lessonLimit: flags.limit ? Number(flags.limit) : undefined,
  });
  console.log(agent ? JSON.stringify(res) : flags.json ? JSON.stringify(res, null, 2) : res.markdown);
  process.exit(0);
}

if (cmd === 'director') {
  if (flags.list === true && !flags.brief && !pos.length) {
    console.log(JSON.stringify(listDirectors(), null, 2));
    process.exit(0);
  }
  const prompt = flags.brief || pos.join(' ');
  const route = routeDirector(prompt, {
    industry: typeof flags.industry === 'string' ? flags.industry : '',
    medium: typeof flags.medium === 'string' ? flags.medium : '',
  });
  const card = loadDirectorCard(route.id);
  if (flags.json) {
    console.log(JSON.stringify({ ...route, cardText: card.content }, null, 2));
  } else {
    console.log(card.content);
  }
  process.exit(0);
}

if (['concept-packet', 'director-packet', 'final-gate-packet'].includes(cmd)) {
  const label = cmd.replaceAll('-', ' ');
  let packet;
  try {
    if (agent || cmd !== 'director-packet') assertFlags(flags, missingValueFlags, { allowed: ['out', 'force'], valueRequired: ['out'] });
    if (agent) requireExactPositionals(1, '<job.json>');
    const build = { 'concept-packet': buildConceptPacket, 'director-packet': buildDirectorPacket, 'final-gate-packet': buildFinalGatePacket }[cmd];
    packet = build(requireJsonFile(pos[0], 'job'));
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
  const jsonText = JSON.stringify(packet, null, agent ? 0 : 2) + '\n';
  if (typeof flags.out === 'string') {
    try {
      writeOutsideRepo(flags.out, jsonText, flags.force === true, label);
    } catch (err) {
      console.error(err.code === 'EEXIST' ? 'Packet already exists. Use --force to replace it.' : err.message);
      process.exit(1);
    }
    console.log(agent ? JSON.stringify({ ok: true, out: path.resolve(flags.out) }) : `Wrote ${label} to ${flags.out}`);
  } else {
    console.log(jsonText);
  }
  process.exit(0);
}

if (cmd === 'check-tally' || cmd === 'check-concepts') {
  try {
    if (cmd === 'check-concepts') assertFlags(flags, missingValueFlags, { allowed: [] });
    const check = cmd === 'check-concepts' ? checkConcepts : checkTally;
    reportCheck(check(requireJsonFile(pos[0], 'job')));
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

if (cmd === 'check-divergence') {
  if (!pos.length) {
    console.error('Supply a job JSON file or 2+ PNG paths: node _tools/mira.mjs check-divergence <job.json | png1 png2 ...> [--max-overlap 0.70]');
    process.exit(2);
  }
  try {
    assertFlags(flags, missingValueFlags, { allowed: ['max-overlap'], valueRequired: ['max-overlap'] });
    const maxOverlap = parseFiniteFlag(flags, 'max-overlap', 0.70);
    let res;
    if (pos.length === 1 && path.extname(pos[0]).toLowerCase() === '.json') {
      res = checkDivergence(requireJsonFile(pos[0], 'job'), { maxOverlap });
    } else {
      res = compareSkeletons(pos, { maxOverlap });
    }
    reportCheck(res);
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

if (cmd === 'verify-print') {
  const target = pos[0];
  if (!target) {
    console.error('Supply an HTML file, directory, URL, or raster image path.');
    process.exit(2);
  }
  try {
    assertFlags(flags, missingValueFlags, {
      allowed: ['width', 'height', 'bleed', 'safe-margin', 'require-text', 'job', 'receipt', 'force'],
      valueRequired: ['width', 'height', 'bleed', 'safe-margin', 'require-text', 'job', 'receipt'],
    });
    if (Array.isArray(flags['require-text']) && flags['require-text'].some((s) => !String(s).trim())) {
      throw new Error('Missing value for --require-text');
    }
    const opts = {
      width: parseFiniteFlag(flags, 'width', undefined),
      height: parseFiniteFlag(flags, 'height', undefined),
      bleed: parseFiniteFlag(flags, 'bleed', undefined),
      safeMargin: parseFiniteFlag(flags, 'safe-margin', undefined),
      requireText: Array.isArray(flags['require-text']) ? flags['require-text'] : [],
      jobPath: typeof flags.job === 'string' ? flags.job : '',
    };
    const res = await verifyPrint(target, opts);
    if (flags.receipt) {
      const file = String(flags.receipt);
      if (!file || path.extname(file).toLowerCase() !== '.json') {
        throw new Error('Supply --receipt <path-outside-repo.json> with a .json extension.');
      }
      const { out, existing } = privateOutput(file, 'receipt');
      if (existing && flags.force !== true) {
        throw new Error('Receipt already exists. Use --force to replace it.');
      }
      const saved = writePrintReceipt(res, out, { exclusive: !existing });
      if (agent) reportCheck(savedAgentProof(res, saved));
    }
    reportCheck(res);
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

if (cmd === 'check-final-gate') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: ['require-selection', 'require-paired-views', 'max-overlap'], valueRequired: ['max-overlap'] });
    requireExactPositionals(1, '<job.json>');
    const maxOverlap = parseFiniteFlag(flags, 'max-overlap', 0.70);
    return { job: requireJsonFile(pos[0], 'job'), maxOverlap };
  }, ({ job, maxOverlap }) => checkFinalGate(job, {
    requireSelection: flags['require-selection'] === true,
    requirePairedViews: Boolean(flags['require-paired-views']),
    maxOverlap,
  }));
}

if (cmd === 'next') {
  try {
    assertFlags(flags, missingValueFlags, { allowed: ['require-polish'] });
    requireExactPositionals(1, '<job.json>');
    const job = requireJsonFile(pos[0], 'job');
    const res = computeNextStep(job, { requirePolish: Boolean(flags['require-polish']) });
    console.log(agent ? JSON.stringify(agentNext(res, job)) : JSON.stringify(res, null, 2));
    process.exit(0);
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
}

if (cmd === 'init-job') {
  const prompt = flags.brief || pos.join(' ');
  if (agent && !prompt.trim()) usageExit('Supply a request before starting an agent job.');
  const options = {
    brief: prompt,
    industry: flags.industry || '',
    medium: typeof flags.medium === 'string' ? flags.medium : '',
  };
  const { job: tmpl, lessons } = prepareJob(options);
  const jsonText = JSON.stringify(tmpl, null, 2) + '\n';
  if (flags.out) {
    try {
      writeOutsideRepo(flags.out, jsonText, flags.force === true, 'job');
    } catch (err) {
      console.error(err.code === 'EEXIST' ? 'Job already exists. Use --force to replace it.' : err.message);
      process.exit(1);
    }
    if (agent) {
      const { state, owner, command } = agentNext(computeNextStep(tmpl), tmpl);
      console.log(JSON.stringify({ job: flags.out, workflowVersion: tmpl.workflowVersion, state, owner,
        ...(owner === 'human' ? { afterClarification: command } : { command }), ...buildAgentBrief(options, lessons) }));
      process.exit(0);
    }
    console.log(`Wrote starter job file to ${flags.out}`);
    const clarity = assessBriefClarity(prompt);
    if (!clarity.clear) console.log(`STOP: ${clarity.reason}\nNo lessons were added. Clarify the request, then run init-job again with --force.`);
  } else {
    console.log(jsonText);
  }
  process.exit(0);
}

if (cmd === 'validate') {
  const res = validateEvidence(undefined, { requireVerified: Boolean(flags.strict) });
  const nichesRes = validatePromotedNiches();
  const merged = {
    ...res,
    ok: res.ok && nichesRes.ok,
    errors: [...(res.errors || []), ...(nichesRes.errors || [])],
    promotedNiches: { ok: nichesRes.ok, count: nichesRes.count },
  };
  console.log(JSON.stringify(merged, null, 2));
  process.exit(merged.ok ? 0 : 1);
}

if (cmd === 'stats') {
  const res = validateEvidence();
  console.log(JSON.stringify(res.stats, null, 2));
  process.exit(res.ok ? 0 : 1);
}

if (cmd === 'select') {
  const res = selectLessons({
    brief: flags.brief || pos.join(' '),
    stage: flags.stage || 'direction',
    industry: flags.industry || '',
    topics: flags.topics ? String(flags.topics).split(',') : [],
    limit: flags.limit ? Number(flags.limit) : 15,
  });
  console.log(JSON.stringify(res, null, 2));
  process.exit(0);
}

if (cmd === 'review-proof') {
  try {
    console.log(JSON.stringify(captureReviewProof(readJson(pos[0])), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  process.exit(0);
}

if (cmd === 'check-creation' || cmd === 'check-review' || cmd === 'check-direction') {
  const check = { 'check-creation': checkCreation, 'check-review': checkReview, 'check-direction': checkDirection }[cmd];
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: cmd === 'check-direction' ? [] : ['require-polish'] });
    requireExactPositionals(1, '<job.json>');
    return requireJsonFile(pos[0], 'job');
  }, job => check(job, { requirePolish: Boolean(flags['require-polish']) }));
}

if (cmd === 'check-learning') {
  const ledgerFile = typeof flags.ledger === 'string' ? flags.ledger : (pos[0] || LEDGER_PATH);
  const res = validateLedger(ledgerFile, { strictTests: Boolean(flags['strict-tests']) });
  reportCheck(res);
}

if (cmd === 'log-learning') {
  const file = pos[0];
  if (!file || !fs.existsSync(file)) {
    console.error(`Missing learning entry JSON file: ${file || '(none)'}`);
    process.exit(2);
  }
  const ledgerFile = typeof flags.ledger === 'string' ? flags.ledger : LEDGER_PATH;
  const entry = readJson(file);
  const res = appendLearningEntry(entry, ledgerFile, { strictTests: Boolean(flags['strict-tests']) });
  reportCheck(res);
}

// ---- Phase 3: calibration, decoy pool, canary lineup, niche promotion ----
// Exit codes: 2 = usage/flag/bad-JSON error, 1 = gate/policy/repo-guard failure, 0 = pass.
function reportCheck(res) {
  const cleanLedger = agent && ['check-learning', 'check-calibration'].includes(cmd) &&
    res.ok && res.warnings?.length === 0 && res.errors?.length === 0;
  console.log(JSON.stringify(cleanLedger ? { ok: true, count: res.count } : res, null, agent ? 0 : 2));
  process.exit(res.ok ? 0 : 1);
}

function usageExit(message) {
  console.error(message);
  process.exit(2);
}

function runPhase3(parse, execute) {
  let args;
  try {
    args = parse();
  } catch (err) {
    usageExit(err.message);
  }
  let res;
  try {
    res = execute(args);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  reportCheck(res);
}

function requireExactPositionals(count, usage) {
  if (pos.length !== count || pos.some(arg => !arg.trim())) {
    throw new Error(`Unexpected positional argument(s): expected ${usage}, got ${pos.length}`);
  }
}

function requireJsonFile(file, label) {
  if (!file || !fs.existsSync(file)) throw new Error(`Missing ${label} JSON file: ${file || '(none)'}`);
  return readJson(file);
}

function requireStringFlags(keys) {
  for (const key of keys) {
    if (typeof flags[key] !== 'string' || !flags[key].trim()) throw new Error(`Missing required option --${key}`);
  }
}

if (cmd === 'calibrate-log') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: ['calibration', 'ledger'], valueRequired: ['calibration', 'ledger'] });
    if (pos.length !== 1) throw new Error(`Unexpected positional argument(s): expected exactly 1 entry JSON file, got ${pos.length}${pos.length ? ': ' + pos.join(' ') : ''}`);
    const entry = requireJsonFile(pos[0], 'calibration entry');
    return {
      entry,
      calPath: typeof flags.calibration === 'string' ? flags.calibration : CALIBRATION_PATH,
      ledgerPath: typeof flags.ledger === 'string' ? flags.ledger : LEDGER_PATH,
    };
  }, ({ entry, calPath, ledgerPath }) => appendCalibrationEntry(entry, calPath, { ledgerPath }));
}

if (cmd === 'check-calibration') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: ['calibration', 'ledger'], valueRequired: ['calibration', 'ledger'] });
    if (flags.calibration !== undefined ? pos.length !== 0 : pos.length > 1) {
      throw new Error(`Unexpected positional argument(s): ${pos.join(' ')} (use either --calibration <file> or one positional file, not both)`);
    }
    return {
      calPath: typeof flags.calibration === 'string' ? flags.calibration : (pos[0] || CALIBRATION_PATH),
      ledgerPath: typeof flags.ledger === 'string' ? flags.ledger : LEDGER_PATH,
    };
  }, ({ calPath, ledgerPath }) => validateCalibration(calPath, { ledgerPath }));
}

if (cmd === 'calibration-stats') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, {
      allowed: ['calibration', 'ledger', 'min-samples', 'threshold'],
      valueRequired: ['calibration', 'ledger', 'min-samples', 'threshold'],
    });
    if (pos.length !== 0) throw new Error(`Unexpected positional argument(s): ${pos.join(' ')}`);
    const minSamples = parseFiniteFlag(flags, 'min-samples', 3);
    if (!Number.isInteger(minSamples) || minSamples < 1) throw new Error(`Invalid value for --min-samples: ${flags['min-samples']} (expected integer >= 1)`);
    const alertThreshold = parseFiniteFlag(flags, 'threshold', 0.60);
    if (alertThreshold < 0 || alertThreshold > 1) throw new Error(`Invalid value for --threshold: ${flags.threshold} (expected 0..1)`);
    return {
      minSamples,
      alertThreshold,
      calPath: typeof flags.calibration === 'string' ? flags.calibration : CALIBRATION_PATH,
      ledgerPath: typeof flags.ledger === 'string' ? flags.ledger : LEDGER_PATH,
    };
  }, ({ calPath, minSamples, alertThreshold, ledgerPath }) => computeCalibrationStats(calPath, { minSamples, alertThreshold, ledgerPath }));
}

if (cmd === 'decoy-add') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, {
      allowed: ['decoy-dir', 'id', 'medium', 'niche', 'reason', 'by', 'tags', 'force'],
      valueRequired: ['decoy-dir', 'id', 'medium', 'niche', 'reason', 'by', 'tags'],
    });
    if (pos.length > 1) throw new Error(`Unexpected positional argument(s): ${pos.slice(1).join(' ')}`);
    if (!pos[0]) throw new Error('Supply an image path: node _tools/mira.mjs decoy-add <image> --decoy-dir <dir> --id <slug> --medium <id> --niche "<text>" --reason "<text>" --by <who>');
    requireStringFlags(['decoy-dir', 'id', 'medium', 'niche', 'reason', 'by']);
    const tags = typeof flags.tags === 'string' ? flags.tags.split(',').map((s) => s.trim()).filter(Boolean) : [];
    return { tags };
  }, ({ tags }) => addDecoy({
    imagePath: pos[0],
    decoyDir: flags['decoy-dir'],
    decoyId: flags.id,
    medium: flags.medium,
    niche: flags.niche,
    reason: flags.reason,
    by: flags.by,
    tags,
    force: flags.force === true,
  }));
}

if (cmd === 'decoy-list') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: ['decoy-dir', 'medium', 'niche'], valueRequired: ['decoy-dir', 'medium', 'niche'] });
    if (pos.length !== 0) throw new Error(`Unexpected positional argument(s): ${pos.join(' ')}`);
    requireStringFlags(['decoy-dir']);
    return {};
  }, () => listDecoys(flags['decoy-dir'], {
    medium: typeof flags.medium === 'string' ? flags.medium : '',
    niche: typeof flags.niche === 'string' ? flags.niche : '',
  }));
}

if (cmd === 'canary-prepare') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, {
      allowed: ['decoy-dir', 'out', 'medium', 'niche', 'decoy-count', 'leader', 'seed'],
      valueRequired: ['decoy-dir', 'out', 'medium', 'niche', 'decoy-count', 'leader', 'seed'],
    });
    requireStringFlags(['decoy-dir', 'out']);
    if (pos.length > 3) throw new Error(`Unexpected positional argument(s): ${pos.slice(3).join(' ')} (expected 1 to 3 candidate images)`);
    if (pos.length < 1) throw new Error('Supply at least one candidate image: node _tools/mira.mjs canary-prepare --decoy-dir <dir> --out <new-dir> <candidate1> [candidate2 ...]');
    const decoyCount = parseFiniteFlag(flags, 'decoy-count', 1);
    if (!Number.isInteger(decoyCount) || decoyCount < 1 || decoyCount > 3) throw new Error(`Invalid value for --decoy-count: ${flags['decoy-count']} (expected integer 1..3)`);
    return { decoyCount, leaderImages: Array.isArray(flags.leader) ? flags.leader : [] };
  }, ({ decoyCount, leaderImages }) => prepareCanaryLineup({
    candidateImages: pos,
    leaderImages,
    decoyDir: flags['decoy-dir'],
    outDir: flags.out,
    medium: typeof flags.medium === 'string' ? flags.medium : '',
    niche: typeof flags.niche === 'string' ? flags.niche : '',
    decoyCount,
    seed: typeof flags.seed === 'string' ? flags.seed : undefined,
  }));
}

if (cmd === 'canary-grade') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: [] });
    if (pos.length > 1) throw new Error(`Unexpected positional argument(s): ${pos.slice(1).join(' ')}`);
    if (!pos[0]) throw new Error('Supply a canary run directory: node _tools/mira.mjs canary-grade <run-dir>');
    return {};
  }, () => gradeCanaryLineup(pos[0]));
}

if (cmd === 'promote-niche') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, {
      allowed: ['slug', 'by', 'ledger-id', 'calibration-id', 'dry-run', 'force'],
      valueRequired: ['slug', 'by', 'ledger-id', 'calibration-id'],
    });
    if (pos.length !== 1) throw new Error(`Unexpected positional argument(s): expected exactly 1 job JSON file, got ${pos.length}${pos.length ? ': ' + pos.join(' ') : ''}`);
    const job = requireJsonFile(pos[0], 'job');
    requireStringFlags(['slug', 'by', 'ledger-id']);
    return { job };
  }, ({ job }) => promoteNicheOverlay({
    job,
    slug: flags.slug,
    by: flags.by,
    ledgerId: flags['ledger-id'],
    calibrationId: typeof flags['calibration-id'] === 'string' ? flags['calibration-id'] : null,
    dryRun: flags['dry-run'] === true,
    force: flags.force === true,
  }));
}

// ---- Phase 4: craft polish and paired viewport renders ----
if (cmd === 'polish-packet') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: ['out'], valueRequired: ['out'] });
    requireExactPositionals(1, '<job.json>');
    return requireJsonFile(pos[0], 'job');
  }, job => {
    const packet = buildPolishPacket(job);
    const json = JSON.stringify(packet, null, agent ? 0 : 2);
    if (!flags.out) {
      console.log(json);
      process.exit(0);
    }
    writeOutsideRepo(flags.out, json + '\n', false, 'polish packet');
    return { ok: true, out: path.resolve(flags.out) };
  });
}

if (cmd === 'check-polish') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: [] });
    requireExactPositionals(1, '<job.json>');
    return requireJsonFile(pos[0], 'job');
  }, job => checkPolish(job));
}

if (cmd === 'compose-sheet') {
  runPhase3(() => {
    assertFlags(flags, missingValueFlags, { allowed: ['out', 'gap', 'padding'], valueRequired: ['out', 'gap', 'padding'] });
    requireExactPositionals(2, '<left.png> <right.png>');
    requireStringFlags(['out']);
    const opts = {};
    for (const key of ['gap', 'padding']) {
      if (flags[key] === undefined) continue;
      if (!/^\d+$/.test(flags[key]) || !Number.isSafeInteger(Number(flags[key]))) {
        throw new Error(`Invalid --${key}: expected a non-negative integer.`);
      }
      opts[key] = Number(flags[key]);
    }
    return opts;
  }, opts => {
    try {
      return composeViewportSheet(pos[0], pos[1], flags.out, opts);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

if (cmd === 'trace') {
  const out = writeTraceIndex();
  console.log(`Wrote ${out}`);
  process.exit(0);
}

if (!workflowCommand) {
  console.error(`Unknown command: ${cmd}`);
  process.exit(2);
}
