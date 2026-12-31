import test from 'node:test';
import assert from 'node:assert/strict';
import { routeCards, buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { inferIndustry, selectLessons } from './lib/select.mjs';
import { assessBriefClarity, inferMedium, rankLessons, routeDirector } from './lib/routing.cjs';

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

test('mobile web apps use DOM proof even with a platform in the brief', () => {
  for (const brief of [
    'Fix only the mobile web app filter button contrast.',
    'Fix only the mobile-web app filter button contrast on iPhone.',
    'Fix only the iOS web app filter button contrast.',
    'Fix only the web app for Android.',
  ]) {
    const director = routeDirector(brief);
    assert.equal(director.id, 'product-ui', brief);
    assert.equal(director.proofLane, 'dom', brief);
    assert.equal(director.industry, 'saas', brief);
  }
});

test('mobile browser context does not request native cards or lessons', () => {
  for (const brief of [
    'Fix only the mobile-web header spacing on iPhone for our cafe menu page.',
    'Fix only the input focus ring and sticky header overflow on iOS Safari mobile-web.',
    'Fix only the input focus ring on Safari on iPhone.',
    'Fix only the iOS Safari dashboard button.',
    'Fix only the mobile Safari header spacing.',
    'Fix only the mobile web app button contrast on the Android browser.',
  ]) {
    const { industry, proofLane } = routeDirector(brief);
    assert.equal(proofLane, 'dom', brief);
    assert.doesNotMatch(industry, /^mobile/, brief);
    assert.ok(!routes(brief, { industry, maxCards: 8 }).some(id => ['03', '04'].includes(id)), brief);
    const { lessons } = selectLessons({ brief, industry, limit: 8 });
    assert.ok(lessons.length > 0, brief);
    assert.ok(!lessons.some(l => ['ios', 'android'].includes(l.topic)), brief);
  }
});

test('excluded browser work does not reroute native screens or remove platform lessons', () => {
  for (const [brief, platform, card] of [
    ['Design iPad kiosk screens for a museum, no browser', 'ios', '03'],
    ['Design a native iPhone checkout, not a website', 'ios', '03'],
    ['Design Android onboarding without a web app', 'android', '04'],
  ]) {
    const route = routeDirector(brief);
    assert.equal(route.proofLane, 'native', brief);
    assert.equal(route.industry, 'mobile-' + platform, brief);
    assert.equal(routes(brief)[0], card, brief);
    assert.equal(selectLessons({ brief, limit: 1 }).lessons[0].topic, platform, brief);
  }
});

test('a missing website is context for building one, including on phone browsers', () => {
  for (const [brief, industry] of [
    ['Our bakery has no website. Design one that works well on iPhone and Android.', 'hospitality'],
    ['The restaurant has no website yet. Create one for customers ordering on iPhone.', 'hospitality'],
    ['Our plumbing company operates without a website. Build one with a booking form.', 'trade'],
    ['Our bakery has no website. Design one for iPhone, not a native app.', 'hospitality'],
    ['Our bakery has no website. Design one for iPhone, no native app.', 'hospitality'],
    ['Our bakery has no website. Design one for iPhone, without an Android app.', 'hospitality'],
    ['Our bakery has no website or mobile app. Design a website for customers.', 'hospitality'],
    ['Our gym has no website. Create one that promotes our mobile app.', 'hospitality'],
  ]) {
    const route = routeDirector(brief);
    assert.deepEqual([route.industry, route.id, route.proofLane], [industry, 'web', 'dom'], brief);
    assert.ok(!routes(brief).some(id => ['03', '04'].includes(id)), brief);
  }
});

test('a missing website does not override an explicit app or native framework', () => {
  for (const [brief, platforms] of [
    ['Our bakery has no website. Design an iPhone app for ordering.', ['03']],
    ['Our bakery has no website. Design a simple mobile app for ordering.', ['03', '04']],
    ['Our bakery has no website. Design an iOS and Android app.', ['03', '04']],
    ['Our bakery has no website. Design a mobile app and then a website.', ['03', '04']],
    ['The restaurant has no website. Build an Android app for customers.', ['04']],
    ['Our gym has no website. Design a mobile app for members.', ['03', '04']],
    ['Our bakery has no website yet. Build a React Native ordering screen.', ['03', '04']],
    ['Our gym operates without a website. Build an Expo app.', ['03', '04']],
    ['There is no mobile app, only a website. Build an Android app.', ['04']],
    ['We run a gym without a mobile app, just a website. Design an iPhone app.', ['03']],
  ]) {
    const route = routeDirector(brief);
    assert.deepEqual([inferMedium(brief), route.id, route.proofLane], ['mobile', 'mobile', 'native'], brief);
    assert.deepEqual(routes(brief).filter(id => ['03', '04'].includes(id)), platforms, brief);
  }
});

test('excluding a website keeps both platforms for a generic native app', () => {
  for (const prompt of ['Design a mobile app for tracking habits', 'Design a React Native app for runners']) {
    const brief = prompt + ', not a website';
    assert.deepEqual(routeDirector(brief), routeDirector(prompt));
    assert.deepEqual(routes(brief), ['03', '04']);
    assert.deepEqual(selectLessons({ brief, limit: 2 }).lessons, selectLessons({ brief: prompt, limit: 2 }).lessons);
  }
});

test('an explicit mobile medium keeps the requested platform when a website is mentioned', () => {
  const brief = 'Design the iOS checkout for the website';
  const medium = 'mobile';
  const job = createJobTemplate({ brief, medium });
  assert.equal(job.industry, 'mobile-ios');
  assert.equal(buildPortableBrief({ brief, medium }).industry, job.industry);
  assert.equal(routeDirector(brief, { medium }).proofLane, 'native');
  assert.equal(routes(brief, { medium })[0], '03');
  assert.equal(selectLessons({ brief, medium, limit: 1 }).lessons[0].topic, 'ios');
  assert.equal(routeDirector(brief).proofLane, 'dom');
});

test('native requests remain native and mixed work preserves deliverable order', () => {
  const native = 'Design an iOS booking app and a mobile-web site';
  assert.equal(routeDirector(native).proofLane, 'native');
  assert.equal(routes(native)[0], '03');
  assert.equal(selectLessons({ brief: native, limit: 1 }).lessons[0].topic, 'ios');
  assert.equal(routeDirector('Design a mobile-web header and an iOS booking app').id, 'web');
  assert.equal(routeDirector('Design a website for a gym that has no website. Build an Android app too.').id, 'web');
  assert.equal(routeDirector('Design a poster for a mobile web app').id, 'print');
  assert.equal(routeDirector('Design an Android browser app').proofLane, 'native');
});

const refresh = 'Light refresh for our existing Toronto bakery website: refine typography, contrast, and spacing while keeping our current logo and preserving the layout.';

test('a retained mark leaves room for craft cards', () => {
  assert.deepEqual(routes(refresh), ['11', '05']);
  assert.ok(!routes('Polish our website and retain the logo.').includes('12'));
});

test('a retained mark excludes replacement advice across lesson topics', () => {
  for (const prompt of [refresh, 'Redesign our existing bakery website. Keep our logo, colors and fonts.']) {
    const { lessons } = selectLessons({ brief: prompt, limit: 8 });
    assert.ok(lessons.length >= 3);
    assert.ok(!lessons.some(l => /rebuild the logo|replace an existing logo/i.test(l.when + ' ' + l.do)));
  }
});

test('explicit replacement and naming requests still get brand guidance', () => {
  const brief = 'Redesign our bakery website and replace the current logo.';
  assert.ok(routes(brief).includes('12'));
  assert.ok(selectLessons({ brief }).lessons.some(l => /replace an existing logo/i.test(l.when)));
  assert.ok(routes('Help with naming our studio. Keep our logo.').includes('12'));
  assert.ok(routes('Keep our existing logo and design a new wordmark.').includes('12'));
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
