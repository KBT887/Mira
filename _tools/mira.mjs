#!/usr/bin/env node
/**
 * Mira CLI — portable design-agent engine for any human or LLM.
 *
 * Usage:
 *   node _tools/mira.mjs brief "<prompt>" [--stage direction|create|review] [--industry <name>] [--medium <id>] [--json]
 *   node _tools/mira.mjs director "<prompt>" [--industry <name>] [--medium <id>] [--json] | --list
 *   node _tools/mira.mjs director-packet <job.json> [--out <path-outside-repo.json>] [--force]
 *   node _tools/mira.mjs check-tally <job.json>
 *   node _tools/mira.mjs next <job.json>
 *   node _tools/mira.mjs references "<prompt>" [--industry <name>] [--stack html|react] [--library-db <path>] [--ui-catalog <path>] [--open-ui <path>] [--design-md <path>] [--json]
 *   node _tools/mira.mjs benchmark <url1> [url2 ...] [--out <dir>]
 *   node _tools/mira.mjs init-job "<prompt>" [--industry <name>] [--medium <id>] [--out <path-outside-repo.json>] [--force]
 *   node _tools/mira.mjs verify <dir-or-url> [--browser] [--baseline <prior-receipt.json>] [--receipt <path>]
 *   node _tools/mira.mjs verify-receipt <receipt.json> [target]
 *   node _tools/mira.mjs lint-copy <target>
 *   node _tools/mira.mjs build-tokens|emit-design-md <palette.json> --out <directory>
 *   node _tools/mira.mjs cards
 *   node _tools/mira.mjs select --brief "..." [--stage direction|create|review] [--industry hospitality] [--topics research,logo] [--limit 15]
 *   node _tools/mira.mjs check-direction <job.json>
 *   node _tools/mira.mjs check-creation <job.json>
 *   node _tools/mira.mjs review-proof <job.json>
 *   node _tools/mira.mjs check-review <job.json>
 *   node _tools/mira.mjs check-learning [--strict-tests] [--ledger <path>]
 *   node _tools/mira.mjs log-learning <entry.json> [--strict-tests] [--ledger <path>]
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
import { listCards, buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { assessBriefClarity, routeDirector } from './lib/routing.cjs';
import { listDirectors, loadDirectorCard, buildDirectorPacket, checkTally, computeNextStep } from './lib/director.mjs';
import { validateLedger, appendLearningEntry, LEDGER_PATH } from './lib/learning-loop.mjs';

import { verifyStatic, verifyTarget, verifyReceipt, writeReceipt } from './lib/verify.mjs';
import { buildTokens, emitDesignMd } from './lib/tokens.mjs';
import { buildModernReferencePack } from './lib/reference-sources.mjs';
import { benchmarkSites } from './lib/scrape-benchmark.mjs';

function parseFlags(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (k === 'force' || k === 'browser' || k === 'strict-tests' || k === 'list' || k === 'json' || !next || next.startsWith('--')) {
        flags[k] = true;
      } else {
        flags[k] = next;
        i++;
      }
    } else {
      pos.push(a);
    }
  }
  return { flags, pos };
}

const [cmd, ...rest] = process.argv.slice(2);
const { flags, pos } = parseFlags(rest);

function writeOutsideRepo(outPath, text, force = false, label = 'Output') {
  const out = path.resolve(outPath);
  const parent = path.dirname(out);
  let ancestor = parent;
  while (!fs.existsSync(ancestor) && ancestor !== path.dirname(ancestor)) ancestor = path.dirname(ancestor);
  const inside = (file) => {
    const rel = path.relative(REPO_ROOT, file);
    return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
  };
  if (inside(out) || inside(fs.realpathSync(ancestor))) throw new Error(`Private ${label.toLowerCase()} files must stay outside Mira.`);
  fs.mkdirSync(parent, { recursive: true });
  const existing = fs.lstatSync(out, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink > 1)) throw new Error('Refusing to replace linked or non-file output.');
  fs.writeFileSync(out, text, { flag: force === true && existing ? 'w' : 'wx' });
}

if (!cmd || cmd === 'help' || cmd === '--help') {
  console.log('Usage: node _tools/mira.mjs <audit|perf|live|watch|compare|brief|director|director-packet|check-tally|next|references|benchmark|init-job|cards|select|lint-copy|verify|verify-receipt|build-tokens|emit-design-md|check-direction|check-creation|review-proof|check-review|check-learning|log-learning|validate|stats|trace> [options]');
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
  console.log(JSON.stringify(pack, null, 2));
  process.exit(0);
}

if (cmd === 'benchmark') {
  if (!pos.length) {
    console.error('Supply one or more live URLs: node _tools/mira.mjs benchmark <url1> [url2 ...] [--out <dir>]');
    process.exit(2);
  }
  const outDir = typeof flags.out === 'string' ? flags.out : '';
  const result = await benchmarkSites(pos, { outDir });
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

if (['verify', 'verify-receipt', 'lint-copy', 'build-tokens', 'emit-design-md'].includes(cmd)) {
  try {
    const [input, target] = pos;
    if (!input) throw new Error('Supply an input path or URL.');
    let result;
    if (cmd === 'verify') {
      const required = !!flags.browser || !!flags.baseline || process.env.MIRA_REQUIRE_BROWSER === '1';
      if (flags.baseline === true) throw new Error('Supply --baseline <prior-receipt.json>.');
      result = await verifyTarget(input, { requireBrowser: required, skipBrowser: !required, baseline: flags.baseline });
      if (flags.receipt) {
        const file = flags.receipt === true ? 'mira-receipt.json' : flags.receipt;
        if (path.extname(file) !== '.json') throw new Error('Use a .json receipt path.');
        writeReceipt(result, file);
      }
    } else if (cmd === 'verify-receipt') {
      result = verifyReceipt(input, target);
    } else if (cmd === 'lint-copy') {
      const { copyFindings: findings } = verifyStatic(input);
      result = { ok: !findings.some(f => f.severity === 'error'), findings };
    } else {
      const out = flags.out || flags['out-dir'];
      if (typeof out !== 'string') throw new Error('Supply --out <directory>.');
      const emit = cmd === 'build-tokens' ? buildTokens : emitDesignMd;
      result = { ok: true, ...emit(readJson(input), out) };
    }
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } catch (err) {
    console.error(err.message);
    process.exitCode = 2;
  }
} else if (cmd === 'cards') {
  console.log(JSON.stringify(listCards(), null, 2));
  process.exit(0);
}

if (process.exitCode !== undefined) process.exit(process.exitCode);

if (cmd === 'brief') {
  const prompt = flags.brief || pos.join(' ');
  const res = buildPortableBrief({
    brief: prompt,
    stage: flags.stage || 'direction',
    industry: flags.industry || '',
    medium: typeof flags.medium === 'string' ? flags.medium : '',
    topics: flags.topics ? String(flags.topics).split(',') : [],
    maxCards: flags.cards ? Number(flags.cards) : 2,
    lessonLimit: flags.limit ? Number(flags.limit) : 8,
  });
  console.log(flags.json ? JSON.stringify(res, null, 2) : res.markdown);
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

if (cmd === 'director-packet') {
  const file = pos[0];
  if (!file || !fs.existsSync(file)) {
    console.error(`Missing job JSON file: ${file || '(none)'}`);
    process.exit(2);
  }
  let packet;
  try {
    packet = buildDirectorPacket(readJson(file));
  } catch (err) {
    console.error(err.message);
    process.exit(2);
  }
  const jsonText = JSON.stringify(packet, null, 2) + '\n';
  if (typeof flags.out === 'string') {
    try {
      writeOutsideRepo(flags.out, jsonText, flags.force === true, 'director packet');
    } catch (err) {
      console.error(err.code === 'EEXIST' ? 'Packet already exists. Use --force to replace it.' : err.message);
      process.exit(1);
    }
    console.log(`Wrote director packet to ${flags.out}`);
  } else {
    console.log(jsonText);
  }
  process.exit(0);
}

if (cmd === 'check-tally') {
  const file = pos[0];
  if (!file || !fs.existsSync(file)) {
    console.error(`Missing job JSON file: ${file || '(none)'}`);
    process.exit(2);
  }
  const res = checkTally(readJson(file));
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

if (cmd === 'next') {
  const file = pos[0];
  if (!file || !fs.existsSync(file)) {
    console.error(`Missing job JSON file: ${file || '(none)'}`);
    process.exit(2);
  }
  const res = computeNextStep(readJson(file));
  console.log(JSON.stringify(res, null, 2));
  process.exit(0);
}

if (cmd === 'init-job') {
  const prompt = flags.brief || pos.join(' ');
  const tmpl = createJobTemplate({
    brief: prompt,
    industry: flags.industry || '',
    medium: typeof flags.medium === 'string' ? flags.medium : '',
  });
  const jsonText = JSON.stringify(tmpl, null, 2) + '\n';
  if (flags.out) {
    try {
      writeOutsideRepo(flags.out, jsonText, flags.force === true, 'job');
    } catch (err) {
      console.error(err.code === 'EEXIST' ? 'Job already exists. Use --force to replace it.' : err.message);
      process.exit(1);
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
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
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

if (cmd === 'check-direction' || cmd === 'check-creation' || cmd === 'check-review') {
  const file = pos[0];
  if (!file || !fs.existsSync(file)) {
    console.error(`Missing job JSON file: ${file || '(none)'}`);
    process.exit(2);
  }
  const job = readJson(file);
  const fn = cmd === 'check-direction' ? checkDirection : cmd === 'check-creation' ? checkCreation : checkReview;
  const res = fn(job);
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

if (cmd === 'check-learning') {
  const ledgerFile = typeof flags.ledger === 'string' ? flags.ledger : (pos[0] || LEDGER_PATH);
  const res = validateLedger(ledgerFile, { strictTests: Boolean(flags['strict-tests']) });
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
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
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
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
