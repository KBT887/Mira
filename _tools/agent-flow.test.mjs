import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, readJson } from './lib/evidence.mjs';
import { buildAgentBrief, createJobTemplate } from './lib/brief.mjs';
import { agentNext, readGuide } from './lib/agent-guide.mjs';
import { computeNextStep } from './lib/director.mjs';
import { addPairedViews, makeCompleteHeavyJob, makeDirectedJob } from './phase4-fixture.mjs';
import { makeTempDir } from './temp-fixture.mjs';

const cli = path.join(REPO_ROOT, '_tools', 'mira.mjs');
const small = 'Fix the focus ring on the checkout button only.';
const large = 'Design a new website for a fictional Toronto bakery selling boxes of six.';
function run(...args) {
  const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.ifError(r.error);
  return r;
}
function data(...args) {
  const r = run(...args);
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('agent intake routes a single edit, a refresh and a full build without copying the playbook', t => {
  const dir = makeTempDir(t, 'mira-agent-');
  for (const [prompt, scope, n] of [[small, 'tweak', 1], ['Polish the existing dashboard and preserve the layout.', 'light', 2], [large, 'heavy', 3]]) {
    const file = path.join(dir, scope + '.json');
    const info = data('init-job', prompt, '--out', file, '--agent');
    const job = readJson(file);
    assert.deepEqual(job, data('init-job', prompt));
    assert.equal(info.job, file);
    assert.equal(info.workflowVersion, job.workflowVersion);
    assert.equal(job.workflowVersion, 5);
    assert.equal(Boolean(job.creation.polish?.required), scope !== 'tweak');
    assert.equal(info.scope, scope);
    assert.equal(info.mode, job.mode);
    assert.equal(info.medium, job.medium);
    assert.equal(info.lessons.length, n);
    assert.deepEqual(info.lessons.map(l => l.lessonId), job.direction.appliedLessons.map(l => l.lessonId));
    assert.ok(info.lessons.every(l => l.when && l.do && l.check));
    assert.ok(info.cards.length && info.cards.every(c => fs.existsSync(path.join(REPO_ROOT, c))));
    assert.match(info.action, scope === 'tweak' ? /defectScope/ : /direction/i);
    const legacy = data('brief', prompt, '--json');
    assert.ok(legacy.markdown.includes('Verified Master Lessons'));
    assert.ok(JSON.stringify(info).length < legacy.markdown.length * 0.3);
    assert.deepEqual(data('brief', prompt, '--agent').lessons, info.lessons);
  }
});

test('agent intake stops on ambiguity and will not replace a private job', t => {
  const file = path.join(makeTempDir(t, 'mira-stop-'), 'job.json');
  const stop = data('init-job', 'Make it nicer', '--agent', '--out', file);
  assert.equal(stop.state, 'BLOCKED_INTAKE');
  assert.ok(stop.questions.length && stop.reason);
  assert.deepEqual(stop.lessons, []);
  assert.equal(readJson(file).direction.appliedLessons.length, 0);
  const before = fs.readFileSync(file);
  assert.notEqual(run('init-job', small, '--agent', '--out', file).status, 0);
  assert.deepEqual(fs.readFileSync(file), before);
  assert.equal(run('init-job', large, '--agent').status, 2);
  assert.equal(run('brief', large, '--agent=bad').status, 2);
  assert.equal(run('brief', large, '--agent', '--json').status, 2);
  assert.equal(run('brief', large, '--agent=false').stdout, run('brief', large).stdout);
});

test('agent intake points builders to core, their director and the actual rules for locked inputs', () => {
  for (const brief of [large, 'Polish the existing dashboard and preserve the layout.']) {
    const job = createJobTemplate({ brief });
    const info = buildAgentBrief({ brief });
    assert.equal(info.core, 'cards/core.md');
    assert.equal(info.director, job.director.card);
    assert.equal(info.overlay, 'directors/_overlay.md');
    for (const file of [info.core, info.director, info.overlay]) assert.ok(fs.existsSync(path.join(REPO_ROOT, file)));
    const next = agentNext(computeNextStep(job));
    const [, guide, ...sections] = next.read.split(' ');
    const rules = readGuide(guide, sections);
    for (const term of ['lockedFacts', 'lockedAssets', 'director.overlay', 'Surface Mode']) assert.ok(rules.includes(term), term);
    assert.ok(next.blockers.some(line => line.includes('understanding')));
    assert.ok(next.blockers.filter(line => line.includes('competitors[')).length <= 1);
  }
});

test('agent guidance distinguishes sketching, building the chosen winner and light repairs', t => {
  const dir = makeTempDir(t, 'mira-winner-');
  const { job } = makeCompleteHeavyJob(t, dir);
  addPairedViews(job, dir);
  job.creation.polish = { required: true };
  delete job.creation.targetFiles;
  const build = computeNextStep(job);
  assert.equal(build.state, 'ANCHOR_BREAK_AND_CREATE');
  assert.match(build.command, /check-creation/);
  assert.equal(agentNext(build).read, 'guide craft 1 3 4 6 7');
  assert.equal(agentNext({ ...build, command: 'node _tools/mira.mjs check-divergence job.json' }).read, 'guide craft 2 3');
  assert.equal(agentNext({ ...build, scope: 'light', state: 'APPLY_REPAIR' }).read, 'guide craft 3 4 6 7');
});

test('agent flag values cannot become part of the saved brief', t => {
  const dir = makeTempDir(t, 'mira-bool-');
  for (const value of ['false', '0', 'true', '1']) {
    const out = path.join(dir, value + '.json');
    const r = run('init-job', small, '--agent', value, '--out', out);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readJson(out).brief, small);
    assert.equal(r.stdout.startsWith('{'), value === 'true' || value === '1');
  }
});

test('agent output refuses unknown options and preserves existing evidence', t => {
  const dir = makeTempDir(t, 'mira-safe-');
  const file = path.join(dir, 'job.json');
  assert.equal(run('init-job', small, '--agent', '--out', file, '--forse').status, 2);
  assert.equal(fs.existsSync(file), false);
  const page = path.join(dir, 'index.html');
  fs.writeFileSync(page, '<p>Opening hours</p>');
  fs.writeFileSync(file, 'keep');
  const r = run('verify', page, '--receipt', file, '--agent');
  assert.notEqual(r.status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), 'keep');
  assert.match(run('verify', page, '--receipt', path.join(REPO_ROOT, 'AGENTS.json'), '--agent').stderr, /outside Mira/);
  assert.equal(run('verify-receipt', file, page, '--agent', '--forse').status, 2);
});

test('a compact next action preserves responsibility and an explicit route to the full blocker list', t => {
  const file = path.join(makeTempDir(t, 'mira-next-'), 'job.json');
  data('init-job', large, '--agent', '--out', file);
  const next = data('next', file);
  const lean = data('next', file, '--agent');
  for (const k of ['state', 'owner', 'command', 'scope', 'proofLane']) assert.equal(lean[k], next[k]);
  assert.equal(lean.blockerCount, next.blockers.length);
  assert.ok(lean.blockers.includes(next.blockers[0]));
  assert.match(lean.details, /next/);
  assert.ok(JSON.stringify(lean).length < JSON.stringify(next).length * 0.5);
  const job = readJson(file);
  job.direction.intake.blockingGaps = ['Need the business address', 'Which brand assets are locked?'];
  fs.writeFileSync(file, JSON.stringify(job));
  const blocked = data('next', file, '--agent');
  assert.equal(blocked.owner, 'human');
  assert.deepEqual(blocked.blockers, data('next', file).blockers);
  assert.doesNotMatch(blocked.command, /--force|init-job/);
});

test('read-only field selection keeps unrelated job data out of view and refuses missing paths', t => {
  const file = path.join(makeTempDir(t, 'mira-view-'), 'job.json');
  fs.writeFileSync(file, JSON.stringify({ direction: { appliedLessons: [{ test: 'active' }] }, flag: false, keep: null, review: 'private' }));
  const before = fs.readFileSync(file);
  const fields = data('view', file, 'direction.appliedLessons.0.test', 'flag', 'keep');
  assert.deepEqual(fields, { 'direction.appliedLessons.0.test': 'active', flag: false, keep: null });
  for (const prop of ['constructor', 'direction.missing', '__proto__', 'toString', 'direction..test']) {
    const result = run('view', file, 'flag', prop);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
  assert.equal(run('view', file).status, 2);
  assert.deepEqual(fs.readFileSync(file), before);
  fs.writeFileSync(file, 'PRIVATE_FIXTURE_TOKEN=example');
  const invalid = run('view', file, 'flag');
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /invalid.*JSON/i);
  assert.doesNotMatch(invalid.stderr, /PRIVATE/);
});

test('ledger checks still validate every record without replaying successful history', t => {
  const full = data('check-learning');
  const lean = data('check-learning', '--agent');
  assert.equal(lean.ok, true);
  assert.equal(lean.count, full.entries.length);
  assert.ok(!('entries' in lean));
  const file = path.join(makeTempDir(t, 'mira-history-'), 'ledger.json');
  fs.writeFileSync(file, JSON.stringify({ schemaVersion: 1, entries: [{}, ...full.entries] }));
  const ordinary = run('check-learning', '--ledger', file);
  const bad = run('check-learning', '--ledger', file, '--agent');
  assert.equal(bad.status, 1);
  assert.deepEqual(JSON.parse(bad.stdout), JSON.parse(ordinary.stdout));
});

test('agent-facing research preserves the full pack outside the repo with no clobbering', t => {
  const out = path.join(makeTempDir(t, 'mira-refs-'), 'refs.json');
  const result = data('references', large, '--agent', '--out', out);
  assert.equal(result.out, out);
  assert.deepEqual(readJson(out), data('references', large));
  assert.ok(JSON.stringify(result).length < fs.statSync(out).size);
  assert.equal(run('references', large, '--agent').status, 2);
  const before = fs.readFileSync(out);
  assert.notEqual(run('references', large, '--agent', '--out', out).status, 0);
  assert.deepEqual(fs.readFileSync(out), before);
  const internal = path.join(REPO_ROOT, 'refs.json');
  assert.match(run('references', large, '--agent', '--out', internal).stderr, /outside Mira/);
});

test('a tweak never asks for director work, competitors or unrelated fields', t => {
  const file = path.join(makeTempDir(t, 'mira-tweak-'), 'job.json');
  data('init-job', small, '--out', file, '--agent');
  const next = data('next', file, '--agent');
  assert.equal(next.state, 'DIRECTION_RESEARCH');
  assert.ok(next.requiredInputs.includes('direction.defectScope'));
  assert.doesNotMatch(JSON.stringify(next), /benchmark packet|director.overlay|Dynamic Niche Overlay/);
  assert.ok(next.read.length);
  const guide = run(...next.read.split(' '));
  assert.equal(guide.status, 0);
  assert.match(guide.stdout, /Understand Before Designing/);
  assert.doesNotMatch(guide.stdout, /## 3\./);
});

test('stage guides resolve exactly the numbered sections the agent requests', () => {
  const review = run('guide', 'review', '2b', '3');
  assert.equal(review.status, 0, review.stderr);
  assert.deepEqual(review.stdout.match(/^## [\d]+b?\./gm), ['## 2b.', '## 3.']);
  assert.match(review.stdout, /review-proof/);
  assert.equal(run('guide', 'craft', '7').status, 0);
  for (const args of [['direction'], ['direction', '87'], ['../../outside', '1'], ['review', '2', 'missing']]) {
    const res = run('guide', ...args);
    assert.equal(res.status, 2);
    assert.equal(res.stdout, '');
  }
});

test('the compact director handoff includes every original blind field and the complete card', t => {
  const dir = makeTempDir(t, 'mira-blind-');
  const file = path.join(dir, 'job.json');
  const packet = path.join(dir, 'packet.json');
  const starter = data('init-job', large);
  starter.review.reviewer = 'do-not-include';
  fs.writeFileSync(file, JSON.stringify(starter));
  const normal = run('director-packet', file);
  assert.equal(normal.status, 0, normal.stderr);
  const compact = run('director-packet', file, '--out', packet, '--agent');
  assert.equal(compact.status, 0, compact.stderr);
  assert.deepEqual(readJson(packet), JSON.parse(normal.stdout));
  assert.ok(readJson(packet).director.cardText.length > 0);
  assert.ok(fs.statSync(packet).size < Buffer.byteLength(normal.stdout));
  assert.doesNotMatch(fs.readFileSync(packet, 'utf8'), /do-not-include/);
  assert.doesNotMatch(compact.stdout, /cardText/);
});

test('agent routing preserves v4 jobs and sends only the neutral packet to v5 concept workers', t => {
  const dir = makeTempDir(t, 'mira-concept-');
  const file = path.join(dir, 'job.json');
  const packet = path.join(dir, 'neutral.json');
  const job = makeDirectedJob();
  job.workflowVersion = 4;
  fs.writeFileSync(file, JSON.stringify(job));
  assert.equal(data('next', file, '--agent').state, 'ANCHOR_BREAK_AND_CREATE');
  job.workflowVersion = 5;
  delete job.direction.thesis;
  delete job.direction.swapTestPassed;
  delete job.direction.paletteOrigin;
  job.direction.intake.inspirationalRefs = ['private inspiration'];
  fs.writeFileSync(file, JSON.stringify(job));
  const next = data('next', file, '--agent');
  assert.equal(next.state, 'INDEPENDENT_CONCEPTS');
  assert.equal(next.read, 'guide direction 6');
  assert.match(run(...next.read.split(' ')).stdout, /neutral packet/);
  const normal = data('concept-packet', file);
  const compact = run('concept-packet', file, '--out', packet, '--agent');
  assert.equal(compact.status, 0, compact.stderr);
  assert.deepEqual(readJson(packet), normal);
  assert.deepEqual(normal.lockedAssets, job.direction.intake.lockedAssets);
  assert.doesNotMatch(fs.readFileSync(packet, 'utf8'), /private inspiration|core\.md|cardText|probePath/);
  assert.doesNotMatch(compact.stdout, /lockedAssets/);
  assert.notEqual(run('concept-packet', file, '--out', packet, '--agent').status, 0);
});
