import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeTempDir } from './temp-fixture.mjs';
import path from 'node:path';
import { buildPortableBrief, listCards } from './lib/brief.mjs';
import { classifyBrief, rankLessons } from './lib/routing.cjs';
import { checkCreation, checkReview } from './lib/gates.mjs';
import { verifyStatic } from './lib/verify.mjs';

// Freeze one user task per card. Adding a card requires adding a case.
const tasks = {
  'core': 'Make it pop.',
  '01': 'Design a WebGL product tour of a camera for shoppers on older phones. How will they inspect the lens if motion or graphics fail?',
  '02': 'Improve the loading and success animation of a payment button on an unreliable connection.',
  '03': 'Redesign the iOS medicine reminder screen for people using large text and VoiceOver.',
  '04': 'Design a native Android delivery dashboard for drivers using one hand, with intermittent connectivity.',
  '05': 'Improve a crowded inventory dashboard table for warehouse staff switching between desktop and phone.',
  '06': 'Audit a guest checkout form that loses entered addresses after a declined card.',
  '07': 'Art direction for an experimental sound museum portfolio. Give it a memorable opening without delaying access to tickets.',
  '08': 'Prepare a brand system walkthrough showing a bakery mark across packaging and storefront signage.',
  '09': 'Use master synthesis to improve a city air quality chart that commuters misunderstand.',
  '11': 'Choose a typography pairing for a Vietnamese tasting menu with long dish names, accents and prices.',
  '12': 'Design a new logo for a bicycle repair cooperative that must work as a tiny monochrome stamp.',
  '13': 'Plan competitor research for an independent hotel website where visitors need reliable arrival and accessibility details.',
  '14': 'Plan visual sourcing with Mobbin and UI libraries for a vanilla HTML flight search form.',
};

test('every active playbook has a benchmark task', () => {
  assert.deepEqual(listCards().map(c => c.id).sort(), Object.keys(tasks).sort());
});

for (const [id, brief] of Object.entries(tasks)) {
  test('brief includes core and the expected guidance for ' + id, () => {
    const result = buildPortableBrief({ brief });
    assert.match(result.markdown, /# Mira: how you work/);
    assert.ok(result.routedCards.length <= 2);
    if (id === 'core') {
      assert.equal(result.clarity.clear, false);
      assert.equal(result.clarity.missingQuestions.length, 6);
      assert.deepEqual(result.lessonIds, []);
      return;
    }
    assert.equal(result.clarity.clear, true);
    assert.ok(result.markdown.includes('mira.mjs check-creation'));
    assert.ok(result.markdown.indexOf('mira.mjs review-proof') > result.markdown.indexOf('mira.mjs check-creation'));
    assert.ok(result.markdown.indexOf('mira.mjs check-review') > result.markdown.indexOf('mira.mjs review-proof'));
    assert.ok(result.routedCards.includes(id), result.routedCards.join(', '));
    assert.ok(result.lessonIds.length);
    const content = fs.readFileSync(new URL('../cards/' + id + '.md', import.meta.url), 'utf8');
    assert.ok(result.markdown.includes(content.trim()));
  });
}

test('table, payment, type and research guidance retains its task-specific checks', () => {
  const checks = {
    '05': [/row ID/i, /quantity/i, /aria-sort/, /focus after sorting/i, /align.*variant/i],
    '06': [/decline/i, /address/i, /status before retry/i, /never store card/i, /unknown progress/i],
    '11': [/Ắ.*ễ.*ộ.*ự.*Đ/u, /tabular prices/i, /wrap names/i, /fallback/i],
    '13': [/source URL/i, /conflicts/i, /marked unknown/i, /directions.*entrance/i],
  };
  for (const [id, patterns] of Object.entries(checks)) {
    const card = fs.readFileSync(new URL('../cards/' + id + '.md', import.meta.url), 'utf8');
    for (const pattern of patterns) assert.match(card, pattern, id + ' lacks ' + pattern);
  }
});

test('triage, surface mode and steering stay independent', () => {
  for (const [brief, scope, mode, steering] of [
    ['Build a new campaign landing page', 'heavy', 'persuade', []],
    ['Polish this inventory dashboard', 'light', 'operate', ['polish']],
    ['Fix only spacing in this manual', 'tweak', 'read', []],
    ['Make the WebGL exhibition bolder', 'light', 'experience', ['bolder']],
    ['Distill the documentation and make it quieter', 'light', 'read', ['distill', 'quieter']],
  ]) assert.deepEqual(classifyBrief(brief), { scope, mode, steering }, brief);
});

test('synonyms retrieve the intended lesson ahead of distractors and exclude unverified videos', () => {
  const pairs = [['typeface', 'typography'], ['colours', 'palette'], ['wcag', 'accessibility'],
    ['smartphone', 'phone'], ['reservations', 'booking'], ['monogram', 'logo']];
  const videos = pairs.map(([title], i) => ({
    id: 'video' + i, title, basis: 'visual', frames: 2,
    lessons: [{ topic: 'craft', when: title, do: 'Compare examples', check: 'Inspect the result' }],
  }));
  for (const [i, [, brief]] of pairs.entries()) {
    const decoy = { ...videos[i], id: 'decoy', title: brief, basis: 'excluded' };
    const result = rankLessons([decoy, ...videos], { brief, industry: 'general', limit: 1 });
    assert.equal(result.lessons[0]?.videoId, videos[i].id, brief);
    assert.ok(result.lessons[0].reasons.some(r => r.startsWith('bm25:')));
  }
});

test('rare query terms outrank common terms at equal length and frequency', () => {
  const videos = ['garden', 'garden', 'garden', 'orchard'].map((title, id) => ({
    id: 'v' + id, title, basis: 'visual', frames: 1, lessons: [{ topic: 'craft' }],
  }));
  const result = rankLessons(videos, { brief: 'garden orchard', limit: 1 });
  assert.equal(result.lessons[0].videoId, 'v3');
});

test('each declared ban and the mobile-first review field independently block approval', () => {
  const flags = ['tracked_caps_eyebrows', 'decorative_section_numbers', 'empty_status_pills',
    'pulsing_dots', 'default_card_grid', 'purple_gradient_slop', 'gratuitous_glass_glow',
    'flat_block_giant_head_thin_list', 'unmotivated_colors_or_props', 'code_jargon_on_screen'];
  for (const flag of flags) {
    for (const triggered of [true, false]) {
      const creation = { slopFlags: { verified: true, [flag]: triggered } };
      const result = checkCreation({ creation });
      assert.equal(result.failures.some(f => f.startsWith('Triggered non-negotiable slop ban: ' + flag)), triggered, flag);
    }
  }
  for (const review of [{}, { cold390FirstChecked: true }]) {
    const failures = checkReview({ review }).failures;
    assert.equal(failures.some(f => f.includes('inspect 390-first.png cold')), !review.cold390FirstChecked);
  }
});

test('card accents and repeated default styling have distinct triggers', t => {
  const dir = makeTempDir(t, 'mira-css-');
  const file = path.join(dir, 'test.css');
  function flags(css, rule) {
    fs.writeFileSync(file, css);
    return verifyStatic(file).staticFindings.some(f => f.rule === rule);
  }
  assert.equal(flags('.card { border-left:4px solid red }', 'side_tab_accent_border'), true);
  assert.equal(flags('blockquote { border-left:4px solid red }', 'side_tab_accent_border'), false);
  const parts = ['body{font-family:Inter}', '.card{background:#fff}', '.icon-tile{background:#def;border-radius:8px}'];
  assert.equal(flags(parts.join('\n'), 'new_2026_default_slop'), true);
  for (const removed of parts)
    assert.equal(flags(parts.filter(p => p !== removed).join('\n'), 'new_2026_default_slop'), false);
});

test('each divergence axis and critique field is enforced independently', () => {
  const axes = ['sequence', 'unitOfInteraction', 'divisionOfLabour', 'entryPoint', 'commitmentPoint'];
  const roughs = [1, 2, 3].map(i => Object.fromEntries(axes.map(a => [a, a + i])));
  for (const axis of axes) {
    const failure = 'Describe how the three directions differ in ' + axis + '.';
    for (const duplicate of [false, true]) {
      const copy = structuredClone(roughs);
      if (duplicate) copy[2][axis] = copy[0][axis];
      assert.equal(checkCreation({ creation: { roughs: copy } }).failures.includes(failure), duplicate);
    }
  }
  for (const field of ['observation', 'problem', 'fix']) {
    const finding = { observation: 'Button cropped', problem: 'Cannot submit', fix: 'Wrap actions', severity: 'major' };
    const missing = () => checkReview({ review: { findings: [finding] } }).failures.includes('review.findings[0].' + field + ' is required.');
    assert.equal(missing(), false);
    delete finding[field];
    assert.equal(missing(), true);
  }
});
