import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EVIDENCE_DIR, loadAllEvidence, readJson, validateEvidence } from './lib/evidence.mjs';
import { buildTraceIndex } from './lib/trace.mjs';

test('Android Developers studies retain their visual-only evidence and timestamps', () => {
  const { byId } = loadAllEvidence();
  for (const [id, times] of [
    ['xS4GpdIQUEo', ['1:56', '2:08', '2:57']],
    ['xPUZENis4gc', ['2:06', '5:55', '13:11', '15:28']],
  ]) {
    const v = byId.get(id);
    assert.ok(v, id);
    assert.equal(v.source.channel, 'Android Developers');
    assert.equal(v.basis, 'visual');
    assert.equal(v.verified.frames, true);
    assert.deepEqual(v.lessons.filter(l => l.topic === 'android').map(l => l.at), times);
  }
});

test('ledger and audit totals match the current evidence, with separate audit bases', () => {
  const { videos } = loadAllEvidence();
  const index = buildTraceIndex();
  assert.ok(index.includes(`Full Video Ledger (All ${videos.length} Records)`));
  assert.equal(fs.readFileSync(path.join(EVIDENCE_DIR, 'INDEX.md'), 'utf8').replaceAll('\r\n', '\n'), index);
  assert.ok(index.includes(`| Visual only | ${videos.filter(v => v.basis === 'visual').length} |`));
  const summary = readJson(path.join(EVIDENCE_DIR, 'audit-summary.json'));
  for (const [name, expected] of Object.entries({ ...summary.collections, totals: summary.totals })) {
    const records = videos.filter(v => name === 'totals' || v.collection === name);
    const keptLessons = records.reduce((n, v) => n + v.lessons.length, 0);
    const heldLessons = records.reduce((n, v) => n + v.verified.heldCount, 0);
    const excludedVideos = records.filter(v => v.basis === 'excluded').length;
    assert.deepEqual(expected, {
      videos: records.length, activeVideos: records.length - excludedVideos, excludedVideos,
      framesInspected: records.filter(v => v.verified.frames).length,
      candidateLessons: keptLessons + heldLessons, keptLessons, heldLessons,
    }, name);
  }
});

test('stale records request review, invalid audit evidence fails validation', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-evidence-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const write = (name, data) => fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(data));
  const v = readJson(path.join(EVIDENCE_DIR, 'platform.json')).find(v => v.basis !== 'excluded');
  write('sources', { [v.id]: { collection: 'platform' } });
  write('data-provenance', { reviewAfterDays: { visual: 365, limited: 90, both: 365 } });
  const check = () => {
    write('platform', [v]);
    return validateEvidence(dir, { requireVerified: true });
  };
  v.verified.auditedAt = '2000-01-01';
  const stale = check();
  assert.equal(stale.ok, true);
  assert.match(stale.warnings.join(' '), /review due/);
  for (const invalid of [{ auditedAt: '2024-02-31' }, { keptCount: 0 }, { note: '' }, { frames: false }]) {
    const original = v.verified;
    v.verified = { ...original, ...invalid };
    assert.equal(check().ok, false, JSON.stringify(invalid));
    v.verified = original;
  }
});

test('UI lessons keep hierarchy guidance without recommending uppercase labels', () => {
  const { videos } = loadAllEvidence();
  const conflicts = videos.filter(v => v.lessons.some(l =>
    /\b(?:uppercase|all[- ]caps)\b.{0,24}\b(?:labels?|headings?|headers?)\b/i.test(l.do + ' ' + l.check)));
  assert.deepEqual(conflicts.map(v => v.id), []);
});
