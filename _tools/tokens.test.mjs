import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeTempDir } from './temp-fixture.mjs';
import path from 'node:path';
import { buildTokens, emitDesignMd, matchesHandoff } from './lib/tokens.mjs';

function fixture(t) {
  const dir = makeTempDir(t, 'mira-tokens-');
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
  assert.deepEqual(Object.keys(tokens), ['primitive', 'semantic', 'component']);
  assert.doesNotMatch(read('DESIGN.md'), /## (Spacing|Radii|Typography|Rules)/);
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

const body = { family: 'Example Sans', size: 16, weight: 400, lineHeight: 1.5 };

test('named dimensions survive both builds and the handoff includes type and rules', t => {
  const { input, dir, read } = fixture(t);
  const design = {
    ...input, spacing: { group: 24, flush: 0 }, radii: { panel: 12.5 },
    typography: { body }, rules: ['One action per view.', '[Link](url) <b>'],
  };
  for (const emit of [buildTokens, emitDesignMd]) {
    emit(design, dir);
    const tokens = JSON.parse(read('tokens.json'));
    const role = tokens.typography.body;
    assert.deepEqual(role.size.$value, { value: 16, unit: 'px' });
    assert.equal(role.family.$value, body.family);
    assert.equal(role.weight.$value, 400);
    assert.equal(role.lineHeight.$value, 1.5);
    assert.match(read('tokens.css'), /--type-body-family: "Example Sans";/);
    for (const [group, name, value] of [['spacing', 'group', 24], ['spacing', 'flush', 0], ['radii', 'panel', 12.5]]) {
      assert.deepEqual(tokens[group][name], { $type: 'dimension', $value: { value, unit: 'px' } });
      assert.ok(read('tokens.css').includes(`--${group}-${name}: ${value}px;`));
    }
  }
  const md = read('DESIGN.md');
  assert.match(md, /--spacing-group.*24px/);
  assert.match(md, /--radii-panel.*12\.5px/);
  assert.match(md, /body.*Example Sans.*16px.*400.*1\.5/);
  assert.match(md, /One action per view\./);
  assert.doesNotMatch(md, /\[Link\]\(url\)|<b>/);
});

test('legacy handoffs remain readable and new bundles detect token drift', t => {
  const { input, dir, read } = fixture(t);
  emitDesignMd(input, dir);
  const doc = read('DESIGN.md');
  assert.ok(matchesHandoff(doc.replace(/^<!-- Tokens: .* -->\n/m, ''), {}));
  assert.equal(matchesHandoff(doc, {}), false);
});

test('each rule stays a literal bullet even when it begins with a Markdown marker', t => {
  const { input, dir, read } = fixture(t);
  const rules = ['1. Check the time.', '- -', '+ Add a stop.', '2) Confirm.', '<North> & East'];
  emitDesignMd({ ...input, rules }, dir);
  assert.deepEqual(read('DESIGN.md').split('## Rules\n\n')[1].split('\n\n')[0].split('\n'), [
    '- 1\\. Check the time.', '- \\- -', '- \\+ Add a stop.', '- 2\\) Confirm.', '- &lt;North&gt; &amp; East',
  ]);
});

test('both commands name misspelled palette fields before writing', t => {
  const { input, dir } = fixture(t);
  for (const emit of [buildTokens, emitDesignMd]) {
    assert.throws(() => emit({ ...input, spcaing: { gap: 24 } }, dir), /spcaing/);
    assert.throws(() => emit({ ...input, typography: { body: { ...body, wieght: 500 } } }, dir), /typography\.body\.wieght/);
  }
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('invalid design decisions leave all generated files untouched', t => {
  const { input, dir, read } = fixture(t);
  const { files } = emitDesignMd(input, dir);
  const before = files.map(read);
  for (const change of [
    { spacing: [] }, { spacing: { 'bad;css': 3 } }, { spacing: { group: -1 } },
    { radii: null }, { radii: { panel: '12px' } }, { radii: { panel: Infinity } },
    { typography: { 'bad role': body } }, { typography: { body: null } },
    ...[{ size: 0 }, { weight: 1001 }, { lineHeight: '1.5' }, { family: 'A\n# B' }]
      .map(field => ({ typography: { body: { ...body, ...field } } })),
    { rules: 'rule' }, { rules: [' '] }, { rules: ['First\n# Heading'] },
  ]) {
    for (const emit of [buildTokens, emitDesignMd]) {
      assert.throws(() => emit({ ...input, spacing: { changed: 1 }, ...change }, dir), /spacing|radii|typography|rules/);
      assert.deepEqual(files.map(read), before);
    }
  }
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
