import test from 'node:test';
import assert from 'node:assert/strict';
import { inferIndustry, assessBriefClarity } from './lib/routing.cjs';
import { getResearchProfile } from './lib/research-profiles.mjs';
import { selectLessons } from './lib/select.mjs';
import { buildPortableBrief, createJobTemplate } from './lib/brief.mjs';
import { checkCreation } from './lib/gates.mjs';

const commerce = /\b(rentals?|car hire|prices?|pricing|checkout|cart|billing|subscriptions?)\b/i;
const storefront = /\b(storefront|shopfront|street[- ]view|exterior entrance|dining room|restaurant menu)\b/i;

const cases = [
  {
    brief: 'Design a local bar and restaurant website for guests checking opening hours and the dinner menu',
    industry: 'hospitality', check: 'placeCheck',
    research: [/Google Maps/i, /satellite/i, /Street View/i, /menu/i],
    exclude: [/\b(saas|billing|subscriptions?|pricing tiers?)\b/i],
  },
  {
    brief: 'Design a banking app for customers sending money and tracking transfers',
    industry: 'finance', check: 'domainCheck',
    research: [/user journeys/i, /trust/i, /transaction.*failed.*recovery/i, /security/i, /accessibility/i],
    exclude: [storefront],
  },
  {
    brief: 'Create a lookbook for an independent clothing brand',
    industry: 'apparel', check: 'domainCheck',
    research: [/audience/i, /cultural influences/i, /fabrics/i, /positioning/i, /editorial.*photography/i, /competitors/i],
  },
  {
    brief: 'Design an interactive field guide to the Moon for December 2026 that works on my phone.',
    industry: 'editorial', check: 'domainCheck',
    research: [/primary scientific.*data verified/i, /observation.*conditions/i, /educational clarity/i],
    exclude: [commerce],
  },
  {
    brief: 'Build an emergency plumbing website for homeowners needing urgent repairs',
    industry: 'trade', check: 'toolCheck',
    research: [/service area/i, /emergency/i, /credibility/i, /booking.*friction/i],
  },
  {
    brief: 'Design a logo and identity from scratch for a new brand',
    industry: 'brand', check: 'domainCheck',
    research: [/monochrome.*16px.*32px/i, /physical reproduction/i],
  },
  {
    brief: 'Design a mobile-first live marine buoy wave and weather telemetry guide for Great Lakes sailors',
    industry: 'unfamiliar', check: 'unfamiliarResearch',
    research: [/domainBrief/, /2 primary domain sources/i, /conventionsLearned/, /trapsAvoided/],
    exclude: [commerce, storefront],
  },
  {
    brief: 'make my thing look cleaner',
    industry: 'unfamiliar', check: 'unfamiliarResearch', clear: false,
  },
];

for (const { brief, industry, check, research = [], exclude = [], clear = true } of cases) {
  test('Transfer benchmark — ' + brief, () => {
    const inferred = inferIndustry(brief);
    assert.equal(inferred, industry);
    const clarity = assessBriefClarity(brief);
    assert.equal(clarity.industry, industry);
    assert.equal(clarity.clear, clear);
    const profile = getResearchProfile(inferred);
    const portable = buildPortableBrief({ brief });
    const job = createJobTemplate({ brief });
    const selected = selectLessons({ brief, limit: 8 });

    assert.equal(portable.industry, industry);
    assert.deepEqual(portable.clarity, clarity);
    assert.equal(portable.researchProfile, industry);
    assert.equal(job.industry, industry);
    assert.equal(selected.industry, industry);
    assert.equal(profile.id, industry);
    assert.equal(profile.checkObject, check);
    assert.ok(job.direction[check], check);
    for (const field of profile.requiredFields) assert.ok(Object.hasOwn(job.direction[check], field), field);
    for (const item of profile.checklist) assert.ok(portable.markdown.includes(item), item);
    for (const pattern of research) assert.match(profile.checklist.join('\n'), pattern);

    const stop = 'STOP: Clarify Before Designing';
    assert.equal(portable.markdown.includes(stop), !clear);
    if (!clear) {
      assert.equal(clarity.missingQuestions.length, 6);
      for (const question of clarity.missingQuestions) assert.ok(portable.markdown.includes(question), question);
      return;
    }

    assert.deepEqual(clarity.missingQuestions, []);
    assert.ok(selected.lessons.length >= 3);
    assert.deepEqual(portable.lessonIds, selected.lessons.map(l => l.lessonId));
    assert.deepEqual(job.direction.appliedLessons.map(l => l.lessonId), portable.lessonIds.slice(0, 3));
    for (const lesson of selected.lessons) {
      assert.ok(portable.markdown.includes(lesson.lessonId), lesson.lessonId);
      for (const pattern of exclude) {
        assert.doesNotMatch([lesson.title, lesson.when, lesson.do, lesson.check].join(' '), pattern, lesson.lessonId);
      }
    }
    if (industry === 'editorial') assert.equal(portable.mode, 'read');
    if (industry === 'brand') {
      assert.ok(portable.routedCards.includes('12'));
      assert.equal(job.creation.isNewBrand, true);
      const markCheck = /16px and 32px/;
      for (const size of [16, 32]) {
        job.creation.logo = { monochrome16pxChecked: true, monochrome32pxChecked: true };
        job.creation.logo['monochrome' + size + 'pxChecked'] = false;
        assert.match(checkCreation(job).failures.join(), markCheck);
      }
      job.creation.logo.monochrome32pxChecked = true;
      assert.doesNotMatch(checkCreation(job).failures.join(), markCheck);
    }
  });
}
