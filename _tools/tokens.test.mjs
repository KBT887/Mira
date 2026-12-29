import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildTokens, emitDesignMd } from './lib/tokens.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-tokens-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const input = {
    name: 'Station', direction: 'Align times for comparing train departures.',
    voice: 'Lead with the destination.', omitted: { motion: 'Static timetable.' },
    primitive: { ink: [0, 0, 0], paper: [1, 0, 0], red: [0.62795536, 0.25768331, 29.233885] },
    semantic: { text: 'ink', surface: 'paper', warning: 'red' },
    component: { 'stop-fill': 'warning', 'stop-text': 'text' },
    contrast: [['text', 'text', 'surface'], ['text', 'stop-text', 'stop-fill'], ['ui', 'stop-fill', 'surface']],
  };
  return { input, dir, read: name => fs.readFileSync(path.join(dir, name), 'utf8') };
}

test('handoff preserves DTCG aliases, CSS variables, decisions and measured linear-sRGB contrast', t => {
  const { input, dir, read } = fixture(t);
  const result = emitDesignMd(input, dir);
  const tokens = JSON.parse(read('tokens.json'));
  assert.deepEqual(tokens.primitive.red.$value, { colorSpace: 'oklch', components: input.primitive.red });
  assert.equal(tokens.semantic.warning.$value, '{primitive.red}');
  assert.equal(tokens.component['stop-fill'].$value, '{semantic.warning}');
  assert.match(read('tokens.css'), /--component-stop-fill: var\(--semantic-warning\)/);
  assert.match(read('tokens.css'), /--primitive-paper: oklch\(1 0 0\)/);
  assert.match(read('DESIGN.md'), /Static timetable/);
  assert.ok(Math.abs(result.minTextRatio - 5.252) < 0.00001);
  assert.ok(Math.abs(result.minUiRatio - 3.99848) < 0.00001);
  const before = read('DESIGN.md');
  emitDesignMd(input, dir);
  assert.equal(read('DESIGN.md'), before);
});

test('unrounded failures block either threshold before writing', t => {
  const { input, dir } = fixture(t);
  for (const [kind, limit] of [['text', 4.5], ['ui', 3]]) {
    input.primitive.grey = [Math.cbrt(1.05 / (limit - 0.001) - 0.05), 0, 0];
    input.semantic.edge = 'grey';
    input.contrast.push([kind, 'surface', 'edge']);
    assert.throws(() => buildTokens(input, dir), new RegExp(kind + ' contrast'));
    assert.deepEqual(fs.readdirSync(dir), []);
    input.contrast.pop();
  }
});

test('rejects unresolved roles, injection, malformed and wide gamut colors, or missing tests', t => {
  const { input, dir } = fixture(t);
  assert.throws(() => buildTokens({ ...input, primitive: { ...input.primitive, ink: [0, 1, 22] } }, dir), /outside sRGB/);
  for (const change of [
    { component: { border: 'missing' } }, { semantic: { 'bad;css': 'ink' } },
    { primitive: { ...input.primitive, ink: [1, null, 0] } },
    { contrast: input.contrast.slice(0, 2) }, { contrast: [['ui', 'text', 'absent']] },
    { contrast: [...input.contrast, ['other', 'text', 'surface']] }, { component: { text: 'text' } },
    { contrast: [['text', 'text', 'surface'], ['ui', 'text', 'surface']] },
    { omitted: { icons: '' } }, { voice: '' },
  ]) assert.throws(() => emitDesignMd({ ...input, ...change }, dir));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('token-only build accepts no prose and never overwrites a hand-written DESIGN.md', t => {
  const { input, dir, read } = fixture(t);
  fs.writeFileSync(path.join(dir, 'DESIGN.md'), 'Existing project');
  assert.throws(() => emitDesignMd(input, dir), /existing DESIGN.md/);
  buildTokens({ ...input, voice: undefined }, dir);
  assert.equal(read('DESIGN.md'), 'Existing project');
});
