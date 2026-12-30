import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compare } from './lib/compare.mjs';
import { readJson } from './lib/evidence.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-compare-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const manifest = path.join(dir, 'run.json');
  const run = path.join(dir, 'run');
  const entries = [0, 1].map(i => ({ 390: `builder-${i}-m.png`, 1440: `builder-${i}-d.png` }));
  for (const entry of entries) {
    fs.writeFileSync(path.join(dir, entry[390]), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAYYAAAABCAYAAADaQgkxAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAAVSURBVDhPY2AYBaNgFIyCUTAKkAAABhkAAQPBM+EAAAAASUVORK5CYII=', 'base64'));
    fs.writeFileSync(path.join(dir, entry[1440]), Buffer.from('iVBORw0KGgoAAAANSUhEUgAABaAAAAABCAYAAAAo2AkkAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAAcSURBVFhH7cExAQAAAMKg9U9tCj+gAAAAAADgYBaBAAHo6nV8AAAAAElFTkSuQmCC', 'base64'));
  }
  fs.writeFileSync(manifest, JSON.stringify({
    tools: ['North', 'South'], model: 'same', budget: '10 min',
    cases: ['Book a room', 'Order dinner'].map(brief => ({ brief, entries })),
  }));
  return { manifest, run, dir };
}

test('blind packet excludes tool names and scores in source order with ties', async t => {
  const { manifest, run } = fixture(t);
  const { packet } = await compare(['prepare', manifest, run]);
  const file = path.join(packet, 'ballot.json');
  assert.equal(fs.readdirSync(packet).length, 9);
  assert.doesNotMatch(fs.readdirSync(packet).join() + fs.readFileSync(file, 'utf8'), /builder|North|South|key.json/);
  await assert.rejects(compare(['prepare', manifest, run]), /EEXIST/);
  await assert.rejects(compare(['score', run]), /ratings/);
  const sheet = readJson(file);
  const { key } = readJson(path.join(run, 'key.json'));
  for (const row of sheet.ballot) {
    for (const side of [row.A, row.B]) {
      for (const name of Object.keys(side)) side[name] = name === 'evidence' ? 'Action visible' : 3;
    }
  }
  sheet.ballot[0].A.craft = 4;
  fs.writeFileSync(file, JSON.stringify(sheet));
  const result = await compare(['score', run]);
  assert.equal(result.ties, 1);
  assert.equal(result.results[key[0].first].wins, 1);
  assert.equal(result.results[key[0].first].meanOutOf20, 15.5);
  assert.equal(result.results[1 - key[0].first].meanOutOf20, 15);
  sheet.ballot[0].B.craft = 5;
  fs.writeFileSync(file, JSON.stringify(sheet));
  await assert.rejects(compare(['score', run]), /ratings/);
  sheet.run = 'different';
  fs.writeFileSync(file, JSON.stringify(sheet));
  await assert.rejects(compare(['score', run]), /Wrong run/);
});

test('incorrect capture widths do not create a partial run', async t => {
  const { manifest, run, dir } = fixture(t);
  fs.copyFileSync(path.join(dir, 'builder-0-m.png'), path.join(dir, 'builder-0-d.png'));
  await assert.rejects(compare(['prepare', manifest, run]), /1440px/);
  assert.equal(fs.existsSync(run), false);
});
