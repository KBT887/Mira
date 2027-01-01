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
    assert.equal(job.workflowVersion, 10);
    const step = computeNextStep(job);
    assert.equal(info.state, step.state);
    assert.equal(info.owner, step.owner);
    assert.equal(info.command, step.command);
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
  assert.equal(stop.owner, 'human');
  assert.ok(!stop.command);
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

test('clarified agent intake reroutes from scratch without replacing the ambiguous job', t => {
  const dir = makeTempDir(t, 'mira-clarify-');
  const file = path.join(dir, 'original.json');
  const stop = data('init-job', 'make it pop', '--agent', '--out', file);
  const original = fs.readFileSync(file);
  const resume = data('next', file, '--agent');
  assert.match(stop.afterClarification, /init-job "<clarified prompt>" --out <new-private-job.json> --agent$/);
  assert.equal(resume.command, stop.afterClarification);
  assert.doesNotMatch(resume.command, /--force/);
  const prompt = 'Fix the button padding on our iOS banking app checkout screen';
  const out = path.join(dir, 'clarified.json');
  const info = data('init-job', prompt, '--out', out, '--agent');
  assert.deepEqual([info.scope, info.industry, info.medium, info.proofLane, info.lessons.length],
    ['tweak', 'mobile-ios', 'mobile', 'native', 1]);
  assert.deepEqual(readJson(out), createJobTemplate({ brief: prompt }));
  assert.deepEqual(fs.readFileSync(file), original);
});

test('agent intake never routes a missing request through the placeholder job', t => {
  const file = path.join(makeTempDir(t, 'mira-empty-'), 'job.json');
  assert.equal(run('init-job', '--agent', '--out', file).status, 2);
  assert.ok(!fs.existsSync(file));
});

test('agent intake points builders to core, their director and the actual rules for locked inputs', () => {
  for (const brief of [large, 'Polish the existing dashboard and preserve the layout.']) {
    const job = createJobTemplate({ brief });
    const info = buildAgentBrief({ brief });
    assert.equal(info.core, 'cards/core.md');
    assert.equal(info.director, job.director.card);
    assert.equal(info.overlay, job.scope === 'heavy' ? 'directors/_overlay.md' : undefined);
    for (const file of [info.core, info.director, info.overlay].filter(Boolean)) assert.ok(fs.existsSync(path.join(REPO_ROOT, file)));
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
  const sketches = { ...build, command: 'node _tools/mira.mjs check-divergence job.json' };
  assert.equal(agentNext(sketches).read, 'guide craft 2 3 6');
  assert.equal(agentNext(sketches, { creation: { isNewBrand: true } }).read, 'guide craft 1 2 3 6');
  assert.equal(agentNext({ ...build, scope: 'light', state: 'APPLY_REPAIR' }).read, 'guide craft 3 4 6 7');
});

test('light work follows the existing-system audit and avoids unnecessary research', () => {
  const job = createJobTemplate({ brief: 'Polish the existing dashboard and preserve the layout.' });
  const lean = agentNext(computeNextStep(job), job);
  assert.equal(lean.scope, 'light');
  assert.match(lean.action, /audit/i);
  assert.doesNotMatch(lean.action, /benchmark packet|niche overlay/i);
  assert.ok(!lean.requiredInputs.includes('director.overlay'));
  assert.match(lean.requiredInputs.join(), /existingSystemAudit/);
  assert.equal(lean.read, 'guide direction 1 2 3 5');
});

test('agent review holds diagnostics until the cold read is sealed, including after a changed observation', t => {
  const { job } = makeCompleteHeavyJob(t, makeTempDir(t, 'mira-cold-'));
  job.review.keyboardChecked = false;
  const sealed = agentNext(computeNextStep(job), job);
  assert.equal(sealed.state, 'INDEPENDENT_REVIEW');
  assert.equal(sealed.read, 'guide review 1 4 5 6 7');
  assert.match(sealed.blockers.join(), /keyboardChecked/);
  job.review.firstThingSeen += ' amended';
  for (const proof of [job.review.proof, null]) {
    job.review.proof = proof;
    const blind = agentNext(computeNextStep(job), job);
    assert.equal(blind.read, 'guide review 3');
    assert.match(blind.command, /review-proof/);
    assert.match(blind.handoff, /fresh reviewer/);
    assert.doesNotMatch(JSON.stringify(blind), /keyboardChecked/);
  }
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

test('an explicit web medium keeps a mobile repair out of native-app playbooks', t => {
  const brief = 'Fix only the mobile review close button focus alignment at 320px with doubled text.';
  const out = path.join(makeTempDir(t, 'mira-mobile-web-'), 'job.json');
  const info = data('init-job', brief, '--medium', 'web', '--out', out, '--agent');
  const full = data('brief', brief, '--medium', 'web', '--json');
  assert.equal(info.proofLane, 'dom');
  assert.ok(info.cards.includes('cards/02.md'));
  assert.ok(!info.cards.some(file => /0[34]\.md/.test(file)));
  assert.deepEqual(info.cards, full.routedCards.map(id => 'cards/' + id + '.md'));
  assert.deepEqual(readJson(out), data('init-job', brief, '--medium', 'web'));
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
  for (const name of ['director-packet', 'concept-packet', 'final-gate-packet', 'polish-packet']) {
    const noFile = run(name, file, '--agent');
    assert.equal(noFile.status, 2);
    assert.match(noFile.stderr, /--out/);
    assert.equal(noFile.stdout, '');
  }
  const compact = run('director-packet', file, '--out', packet, '--agent');
  assert.equal(compact.status, 0, compact.stderr);
  assert.deepEqual(JSON.parse(compact.stdout), { ok: true, out: packet });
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
  assert.match(next.handoff, /Do not assign/);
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

test('shop quantities and mobile-friendly wording do not request signup or logo lessons', () => {
  const brief = 'Build a mobile-friendly website for a fictional shop where I can fill a box of six, change my picks, and see the total in Canadian dollars.';
  for (const stage of ['direction', 'create']) {
    const ids = brief => buildAgentBrief({ brief, stage }).lessons.map(l => l.lessonId);
    assert.deepEqual(ids(brief), ids(brief.replace('mobile-friendly', 'mobile').replace('box of six', 'six')));
  }
});

test('task-led shops keep the web surface and the creative brief reaches compact workers', () => {
  for (const brief of [
    'Build a mobile-friendly website for a fictional shop where I can fill a box of six, change my picks, and see the total.',
    'Build a configurator for an outdoor furniture store website.',
    'Design a website for a tea shop where I can customize a bundle.',
  ]) {
    const start = buildAgentBrief({ brief });
    assert.equal(start.mode, 'operate');
    assert.equal(start.medium, 'web');
    assert.equal(createJobTemplate({ brief }).mode, start.mode);
    assert.match(start.imagery, /real photo/i);
    assert.match(start.action, /task/i);
  }
  assert.equal(buildAgentBrief({ brief: 'A landing page promoting our product configurator' }).mode, 'persuade');
  assert.equal(buildAgentBrief({ brief: 'A website for a neighbourhood tea shop' }).mode, 'persuade');
});

test('a guide to a subject starts with reading and keeps a promotional page separate', () => {
  const brief = 'Design a guide to local bird species.';
  for (const route of [buildAgentBrief({ brief }), createJobTemplate({ brief })]) {
    assert.deepEqual([route.industry, route.medium, route.mode], ['editorial', 'web', 'read']);
  }
  assert.equal(buildAgentBrief({ brief: 'A landing page for a guide to local birds' }).mode, 'persuade');
});

test('a supporting guide does not displace the primary task or industry', () => {
  for (const [brief, mode, medium, industry] of [
    ['Build a banking app with a guide to overdraft fees.', 'operate', 'product-ui', 'finance'],
    ['Build a dashboard with a short guide to each metric.', 'operate', 'product-ui', 'saas'],
    ['Build a website for our restaurant with a guide to our wine list.', 'persuade', 'web', 'hospitality'],
  ]) {
    const info = buildAgentBrief({ brief });
    assert.deepEqual([info.mode, info.medium, info.industry], [mode, medium, industry], brief);
  }
});

test('shopping actions distinguish a customer choice from the design assignment', () => {
  for (const action of ['customers can fill their box', 'you can build your own box', 'I can edit my order']) {
    assert.equal(buildAgentBrief({ brief: 'A website for a doughnut shop where ' + action }).mode, 'operate');
  }
  for (const brief of ['Build a basket weaving studio website', 'Build a box office website for a theatre',
    'Edit the order of the sections on our bakery homepage', 'Build a bundle of social media posts for a bakery']) {
    assert.equal(buildAgentBrief({ brief }).mode, 'persuade', brief);
  }
});

test('light jobs missing their saved industry request the same overlay as the gate', () => {
  const job = createJobTemplate({ brief: 'Polish the existing inventory dashboard and preserve the layout.' });
  delete job.industry;
  for (const version of [6, 7]) {
    job.workflowVersion = version;
    const raw = computeNextStep(job);
    assert.match(raw.blockers.join(), /director\.overlay/);
    assert.ok(raw.requiredInputs.includes('director.overlay'));
    assert.deepEqual(agentNext(raw, job).requiredInputs, raw.requiredInputs);
  }
});

test('compact and portable briefs ask only for research and decisions relevant to the scope', () => {
  for (const brief of [small, 'Polish the existing inventory dashboard and preserve the layout.']) {
    const full = data('brief', brief, '--json');
    assert.doesNotMatch(full.markdown, /chosenRough|benchmark <leader|directors\/_overlay/);
    assert.equal(full.director.overlayRequired, false);
    const job = createJobTemplate({ brief });
    assert.equal(job.director.overlay, undefined);
    const raw = computeNextStep(job);
    assert.doesNotMatch(JSON.stringify(raw.hostHint), /leader scraping/);
    assert.deepEqual(raw.requiredInputs, agentNext(raw, job).requiredInputs);
    assert.equal(buildAgentBrief({ brief }).overlay, undefined);
    assert.match(full.markdown, /check-review/);
  }
  const custom = { brief: 'Polish the existing website for our apiary', industry: 'apiculture' };
  assert.ok(buildAgentBrief(custom).overlay);
  const job = createJobTemplate(custom);
  assert.ok(job.director.overlay);
  assert.ok(agentNext(computeNextStep(job), job).requiredInputs.includes('director.overlay'));
  assert.match(data('brief', large, '--json').markdown, /chosenRough/);
});
