import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyStatic } from './lib/verify.mjs';

function scan(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-css-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return (css, markup = '') => {
    fs.writeFileSync(path.join(root, 'a.css'), css);
    fs.writeFileSync(path.join(root, 'index.html'), markup);
    return verifyStatic(root).staticFindings.map(f => f.rule);
  };
}

test('nested CSS retains parent declarations on either side without combining children or media queries', t => {
  const rules = scan(t);
  const result = rules(`@layer base { .card {
    border-left:4px solid red; text-transform:uppercase;
    & h2 { color:red; &::before { content:"} ; {" } }
    @media (width > 640px) { &:hover { height:100vh } }
    letter-spacing:.1em
  } }`);
  for (const rule of ['side_tab_accent_border', 'tracked_caps_eyebrows', 'raw_vh_viewport_bug'])
    assert.ok(result.includes(rule), rule);
  assert.deepEqual(rules('.k{text-transform:uppercase;& b{letter-spacing:.1em}}'), []);
  assert.deepEqual(rules('.k{text-transform:uppercase}@media print{.k{letter-spacing:.1em}}'), []);
  assert.deepEqual(rules('.x{content:"border-left:4px solid red;"}'), []);
});

test('uppercase labels use a strict >0.03em boundary across CSS and utility classes', t => {
  const rules = scan(t);
  for (const em of ['.029', '.03', '.031', '.04', '.1']) {
    const expected = Number(em) > 0.03;
    for (const [css, markup] of [
      [`.k{text-transform:uppercase}.k{letter-spacing:${em}em}`],
      [`.k{letter-spacing:${em}em}`, '<p class=k>OUR STORY</p>'],
      ['', `<p class="uppercase text-xs tracking-[${em}em]">Our story</p>`],
    ]) assert.equal(rules(css, markup).includes('tracked_caps_eyebrows'), expected, css || markup);
  }
  assert.deepEqual(rules('.k{letter-spacing:.05em}', '<p class="k">Our story</p>'), []);
  assert.deepEqual(rules('.k{text-transform:uppercase;letter-spacing:.1em}.k{letter-spacing:0}'), []);
});

test('side stripes support logical, longhand and inset forms and spare ordinary borders', t => {
  const rules = scan(t);
  for (const css of ['box-shadow:0 1px 2px #0002, inset 4px 0 0 red', 'border-left:solid 4px red',
    'border:0 solid red;border-width:0 0 0 4px', 'border-inline-start:4px solid red', 'border-left-width:4px;border-left-style:solid;border-left-color:red', 'box-shadow:inset 4px 0 red']) {
    assert.ok(rules('.card{' + css + '}').includes('side_tab_accent_border'), css);
    assert.deepEqual(rules('blockquote{' + css + '}'), []);
  }
  for (const name of ['border-l-[4px]', 'border-s-4']) {
    assert.ok(rules('', '<div class="' + name + '">Box</div>').includes('side_tab_accent_border'));
  }
  for (const css of ['border-left:1px solid red', 'border-left-width:4px;border-left-style:none', 'box-shadow:inset 4px 0 5px red'])
    assert.deepEqual(rules('.card{' + css + '}'), []);
});

test('cream and terracotta must occur together and v4 gradients retain stop checks', t => {
  const rules = scan(t);
  assert.ok(rules('body{background:#F4F1EA;color:#d97757}').includes('cream_terracotta_default'));
  assert.deepEqual(rules('body{background:#f4f1ea}/* color:#d97757 */'), []);
  assert.deepEqual(rules('body{color:#d97757}'), []);
  assert.ok(rules('', '<div class="bg-linear-to-r from-fuchsia-500 to-pink-500">x</div>').includes('purple_gradient_slop'));
  assert.deepEqual(rules('', '<div class="bg-linear-to-r from-black to-white">x</div>'), []);
});

test('renamed icon tiles are matched through their markup', t => {
  const rules = scan(t);
  const css = 'body{font-family:Inter}.feature-box{background:#fff}.glyph{background:#eef;border-radius:8px}';
  assert.ok(rules(css, '<div class="feature-box"><i class="glyph"></i>x</div>').includes('new_2026_default_slop'));
  const photo = 'body{font-family:Inter}.card{background:#fff}.photo{border-radius:12px;background:#eee}';
  assert.deepEqual(rules(photo, '<div class=card><img class="photo" src=a.jpg alt=x></div>'), ['inter_monoculture']);
  assert.ok(!rules(css, '<p class="glyph">Plain text</p>').includes('new_2026_default_slop'));
});
