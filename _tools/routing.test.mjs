import test from 'node:test';
import assert from 'node:assert/strict';
import { routeCards, buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { inferIndustry, selectLessons } from './lib/select.mjs';
import { assessBriefClarity, rankLessons } from './lib/routing.cjs';

const routes = (brief, options) => routeCards(brief, options).map(c => c.id);

test('framework titles use existing craft cards without adding a second playbook', () => {
  for (const [title, card] of [
    ['Refactoring UI', '05'], ['On Web Typography', '11'], ['Don’t Make Me Think', '06'],
    ['The Design of Everyday Things', '06'], ['Apple Human Interface Guidelines', '03'],
    ['Microinteractions', '02'], ['Top Design: award-winning web techniques', '07'],
    ['Lean UX', '06'], ['Steve Jobs Design Review', '08'],
  ]) assert.equal(routes(title)[0], card, title);
  assert.ok(routes("Don't Make Me Think").includes('06'));
  assert.equal(routes('Top Design')[0], '07');
  assert.equal(routes('steve-jobs-design-review')[0], '08');
  const [experiment] = selectLessons({ brief: 'Lean UX' }).lessons;
  assert.match(experiment.check, /disprove/);
  assert.ok(!routes('Brand guidelines for an orchard').includes('03'));
});

test('platform-neutral mobile includes both platforms, specific prompts respect the platform', () => {
  assert.deepEqual(routes('make a killer mobile app UI'), ['03', '04']);
  assert.deepEqual(routes('Mobile booking app for a barber'), ['03', '04']);
  assert.deepEqual(routes('Design an iOS and Android dashboard'), ['03', '04']);
  assert.deepEqual(routes('make a mobile web landing page').includes('03'), false);
  assert.deepEqual(routes('Android app with a tab bar and a form'), ['04', '06']);
  assert.equal(inferIndustry('Fix the search bar on the dashboard'), 'saas');
  assert.equal(inferIndustry('Adjust the email field by one pixel'), 'saas');
  assert.equal(inferIndustry('A café site'), 'hospitality');
});

test('research, creation and review are distinct, limited, and specialized', () => {
  assert.equal(routes('UI audit for a financial dashboard', { stage: 'research' })[0], '13');
  assert.equal(routes('Stage 0 for a mobile app')[0], '13');
  assert.equal(routes('Design a logo for a bakery', { stage: 'create' })[0], '12');
  assert.deepEqual(routes('Design a restaurant booking form', { stage: 'review' }), ['05', '06']);
  assert.deepEqual(routes('Fix the text on this button', { maxCards: 0 }), []);
});

test('select the surface by user task and keep light and tweak jobs proportionate', () => {
  const heavy = createJobTemplate({ brief: 'A landing page for an accounting app' });
  assert.equal(heavy.mode, 'persuade');
  assert.equal(heavy.scope, 'heavy');
  assert.equal(heavy.direction.competitors.length, 5);
  assert.equal(heavy.creation.roughs.length, 3);
  for (const key of ['sequence', 'unitOfInteraction', 'divisionOfLabour', 'entryPoint', 'commitmentPoint']) {
    assert.equal(heavy.creation.roughs[0][key], '');
  }
  assert.equal(heavy.direction.sources[0].status, 'unverified');
  assert.equal(heavy.direction.sources[0].observedAt, '');
  assert.equal(heavy.creation.slopFlags.verified, false);
  assert.equal(heavy.creation.slopFlags.empty_status_pills, null);
  assert.equal(heavy.creation.viewports['390'].horizontalOverflowPx, null);
  const light = createJobTemplate({ brief: 'Polish the existing dashboard and make it quieter' });
  assert.equal(light.mode, 'operate');
  assert.equal(light.scope, 'light');
  assert.deepEqual(light.steering, ['polish', 'quieter']);
  assert.equal(light.direction.existingSystemAudit, '');
  assert.equal(light.direction.appliedLessons.length, 2);
  assert.equal(light.creation.roughs, undefined);
  const tweak = createJobTemplate({ brief: 'Fix only the spacing in this article' });
  assert.equal(tweak.scope, 'tweak');
  assert.equal(tweak.mode, 'read');
  assert.equal(tweak.direction.defectScope, '');
  assert.equal(tweak.direction.appliedLessons.length, 1);
  assert.equal(tweak.direction.competitors, undefined);
  assert.equal(tweak.creation.roughs, undefined);
  const art = buildPortableBrief({ brief: 'A WebGL product story' });
  assert.equal(art.mode, 'experience');
  assert.match(art.markdown, /experience/i);
});

test('finance and apparel take precedence over generic software, shop and brand cues', () => {
  assert.equal(inferIndustry('A fintech dashboard for payment disputes'), 'finance');
  assert.equal(inferIndustry('Mobile banking app for balance checks'), 'finance');
  assert.equal(inferIndustry('Online shop for an independent apparel brand'), 'apparel');
  assert.equal(inferIndustry('A streetwear lookbook'), 'apparel');
});

test('clarity distinguishes unfamiliar work from an empty or vague request', () => {
  const brief = 'Map tidal currents for kayakers crossing an inlet';
  assert.equal(inferIndustry(brief), 'unfamiliar');
  const concrete = assessBriefClarity(brief);
  assert.equal(concrete.clear, true);
  assert.equal(concrete.industry, 'unfamiliar');
  assert.deepEqual(concrete.missingQuestions, []);
  for (const vague of ['', 'make my thing look cleaner', 'design something cool']) {
    const result = assessBriefClarity(vague);
    assert.equal(result.industry, 'unfamiliar');
    assert.equal(result.clear, false);
    assert.equal(new Set(result.missingQuestions).size, 6);
  }
});

test('non-commercial guides filter sales advice and software filters storefront advice', () => {
  const videos = topic => [
    ['neutral', 'Compare timestamps', 'Read the data', 'Show units', 'Verify labels'],
    ['rental', 'Rental car comparison', 'Read the data', 'Show units', 'Verify labels'],
    ['pricing', 'Compare plans', 'Review pricing', 'Show units', 'Verify labels'],
    ['cart', 'Compare quantities', 'Read the data', 'Update the cart', 'Test checkout'],
    ['store', 'Map the storefront', 'Read the data', 'Show units', 'Verify labels'],
    ['street', 'Map the block', 'Read the data', 'Show units', 'Check Street View'],
  ].map(([id, title, when, action, check]) => ({
    id, title, basis: 'both', frames: true,
    lessons: [{ topic, at: '0:10', when, do: action, check }],
  }));
  const ids = (brief, topic = 'ux') => rankLessons(videos(topic), { brief, maxPerTopic: 6 })
    .lessons.map(l => l.videoId);
  for (const [brief, topic] of [['A Moon field guide with data', 'branding'], ['Tidal data for kayakers', 'ux']]) {
    const selected = ids(brief, topic);
    const commercial = ids(brief + ' with rental options', topic);
    assert.ok(selected.includes('neutral'));
    for (const id of ['rental', 'pricing', 'cart']) {
      assert.ok(commercial.includes(id), id);
      assert.ok(!selected.includes(id), id);
    }
  }
  for (const brief of ['A banking dashboard', 'A SaaS dashboard']) {
    const selected = ids(brief);
    const physical = ids(brief + ' for a storefront');
    assert.ok(selected.includes('neutral'));
    assert.ok(physical.includes('store') && physical.includes('street'));
    assert.ok(!selected.includes('store'));
    assert.ok(!selected.includes('street'));
  }
});

test('BM25 matches synonyms as whole words, filters noise and honours diversity limits', () => {
  const videos = ['Fonts', 'Comfort', 'Typeface', 'Fontastic'].map((word, i) => ({
    id: String(i), title: word, basis: 'both', frames: true,
    lessons: [{ topic: 'typography', at: '0:10', when: word, do: word, check: word }],
  }));
  const rank = opts => rankLessons(videos, { brief: 'font', ...opts }).lessons;
  assert.deepEqual(rank().map(l => l.title).sort(), ['Fonts', 'Typeface']);
  assert.equal(rank({ maxPerTopic: 1 }).length, 1);
  assert.equal(rank({ brief: 'zzyzx' }).length, 0);
  assert.equal(rank({ topics: ['typography'], maxPerTopic: 0 }).length, 0);
  assert.ok(rank().every(l => l.reasons.some(s => s.startsWith('bm25:'))));
});

test('interactive field guides route to reading, explanation and controls', () => {
  const brief = 'Design an interactive field guide to the Moon for December 2026 that works on my phone.';
  const result = buildPortableBrief({ brief });
  assert.equal(result.industry, 'editorial');
  assert.equal(result.mode, 'read');
  assert.equal(createJobTemplate({ brief }).mode, 'read');
  const lessons = result.markdown.split('## Verified Master Lessons for This Brief')[1];
  assert.match(lessons, /chart|data visualization/i);
  assert.match(lessons, /controls?|keyboard|slider/i);
  assert.doesNotMatch(lessons, /rental|price|pricing|checkout|cart\b|signup/i);
  assert.equal(inferIndustry('A pocket field guide to coastal birds'), 'editorial');
  assert.equal(buildPortableBrief({ brief: 'A landing page for a field guide' }).mode, 'persuade');
});
