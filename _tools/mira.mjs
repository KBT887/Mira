#!/usr/bin/env node
/**
 * Mira CLI — portable design-agent engine for any human or LLM.
 *
 * Usage:
 *   node _tools/mira.mjs brief "<prompt>" [--stage direction|create|review] [--industry <name>] [--json]
 *   node _tools/mira.mjs init-job "<prompt>" [--industry <name>] [--out <path-outside-repo.json>]
 *   node _tools/mira.mjs cards
 *   node _tools/mira.mjs select --brief "..." [--stage direction|create|review] [--industry hospitality] [--topics research,logo] [--limit 15]
 *   node _tools/mira.mjs check-direction <job.json>
 *   node _tools/mira.mjs check-creation <job.json>
 *   node _tools/mira.mjs check-review <job.json>
 *   node _tools/mira.mjs validate [--strict]
 *   node _tools/mira.mjs stats
 *   node _tools/mira.mjs trace
 */
import fs from 'node:fs';
import path from 'node:path';
import { validateEvidence, readJson } from './lib/evidence.mjs';
import { selectLessons } from './lib/select.mjs';
import { checkDirection, checkCreation, checkReview } from './lib/gates.mjs';
import { writeTraceIndex } from './lib/trace.mjs';
import { listCards, buildPortableBrief, createJobTemplate } from './lib/brief.mjs';

function parseFlags(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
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

if (!cmd || cmd === 'help' || cmd === '--help') {
  console.log('Usage: node _tools/mira.mjs <brief|init-job|cards|select|check-direction|check-creation|check-review|validate|stats|trace> [options]');
  process.exit(0);
}

if (cmd === 'cards') {
  console.log(JSON.stringify(listCards(), null, 2));
  process.exit(0);
}

if (cmd === 'brief') {
  const prompt = flags.brief || pos.join(' ');
  const res = buildPortableBrief({
    brief: prompt,
    stage: flags.stage || 'direction',
    industry: flags.industry || '',
    topics: flags.topics ? String(flags.topics).split(',') : [],
    maxCards: flags.cards ? Number(flags.cards) : 2,
    lessonLimit: flags.limit ? Number(flags.limit) : 8,
  });
  console.log(flags.json ? JSON.stringify(res, null, 2) : res.markdown);
  process.exit(0);
}

if (cmd === 'init-job') {
  const prompt = flags.brief || pos.join(' ');
  const tmpl = createJobTemplate({ brief: prompt, industry: flags.industry || '' });
  const jsonText = JSON.stringify(tmpl, null, 2) + '\n';
  if (flags.out) {
    fs.mkdirSync(path.dirname(path.resolve(flags.out)), { recursive: true });
    fs.writeFileSync(flags.out, jsonText, 'utf8');
    console.log(`Wrote starter job file to ${flags.out}`);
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

if (cmd === 'trace') {
  const out = writeTraceIndex();
  console.log(`Wrote ${out}`);
  process.exit(0);
}

console.error(`Unknown command: ${cmd}`);
process.exit(2);
