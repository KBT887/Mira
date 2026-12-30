import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadAllEvidence } from './lib/evidence.mjs';
import { buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { rankLessons } from './lib/routing.cjs';
import { searchInteractionReferences, searchBrandDesignSystems } from './lib/reference-sources.mjs';

const videos = loadAllEvidence().videos;
const cases = JSON.parse(fs.readFileSync(new URL('./relevance.json', import.meta.url), 'utf8'));

for (const set of ['development', 'holdout']) {
  test('lesson precision at five: ' + set, t => {
    const ids = new Set(videos.flatMap(v => v.lessons.map((_, i) => v.id + '#' + (i + 1))));
    const group = cases.filter(c => c.set === set);
    assert.equal(group.length, 10);
    let hits = 0;
    for (const { brief, relevant } of group) {
      for (const id of relevant) assert.ok(ids.has(id), id);
      const { lessons } = rankLessons(videos, { brief, limit: 5 });
      const count = lessons.filter(l => relevant.includes(l.lessonId)).length;
      t.diagnostic(count + '/5 ' + brief);
      hits += count;
    }
    assert.ok(hits >= (set === 'development' ? 36 : 29), set + ' hits: ' + hits);
    t.diagnostic(set + ' ' + hits + '/' + group.length * 5);
  });
}

test('unknown subjects do not pull unrelated examples through generic words', () => {
  for (const brief of ['Design a funeral home website', 'zzyzx qqqq vvvv']) {
    assert.deepEqual(rankLessons(videos, { brief }).lessons, []);
    assert.deepEqual(buildPortableBrief({ brief }).lessonIds, []);
    assert.deepEqual(createJobTemplate({ brief }).direction.appliedLessons, []);
  }
  const logos = rankLessons(videos, { brief: 'Compare logo directions', limit: 4 });
  assert.ok(logos.lessons.some(l => l.lessonId === '74-EeUheUQA#1'));
  const family = cases.find(c => c.brief.includes('grieving families'));
  const hits = rankLessons(videos, { brief: family.brief, limit: 5 }).lessons;
  assert.ok(hits.length > 0);
  for (const hit of hits) assert.doesNotMatch(hit.when, /families.*weight|creative directions|visual directions/i);
  const brief = 'A clinic filter table with multiple criteria';
  assert.ok(rankLessons(videos, { brief, limit: 3 }).lessons.some(l => /filter/i.test(l.when)));
});

test('reference matches must be tied to the brief, not just a domain expansion', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-retrieval-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.mkdirSync(path.join(root, 'guides'));
  fs.writeFileSync(path.join(root, 'guides/index.json'), JSON.stringify({ entries: { a: 'a.md', b: 'b.md' } }));
  fs.writeFileSync(path.join(root, 'a.md'), '# Google Home Dark product data');
  fs.writeFileSync(path.join(root, 'b.md'), '# Filter menu');
  fs.mkdirSync(path.join(root, 'design-md', 'atlas'), { recursive: true });
  fs.writeFileSync(path.join(root, 'design-md', 'atlas', 'DESIGN.md'), '# Atlas');
  fs.writeFileSync(path.join(root, 'README.md'), '- [**Atlas**](https://getdesign.md/atlas/design-md) - Dark product data');
  const opts = { openUiPath: root, designMdPath: root };
  assert.deepEqual(searchInteractionReferences('zzyzx', opts).entries, []);
  assert.deepEqual(searchInteractionReferences('Design a funeral home website', opts).entries, []);
  assert.deepEqual(searchBrandDesignSystems('zzyzx', opts).entries, []);
  assert.deepEqual(searchInteractionReferences('filter', opts).entries.map(e => e.code), ['b']);
  assert.equal(searchBrandDesignSystems('Atlas', opts).entries[0].brand, 'Atlas');
});
