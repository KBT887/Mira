import test from 'node:test';
import assert from 'node:assert/strict';
import { createJobTemplate } from './lib/brief.mjs';
import { needsNewMark } from './lib/concepts.mjs';

function needsProof(brief) {
  return createJobTemplate({ brief }).creation.isNewBrand;
}

test('an open fictional business needs a mark even when it already has a name', () => {
  for (const brief of [
    'Build a website for a fictional Toronto doughnut shop.',
    'Design a site for an invented café called Briar.',
    'Design a fictional tea shop. Keep the supplied brand name.',
    'Build a website for a fictional shop. We do not have a logo.',
    'Build a site for a fictional shop. No logo provided.',
    'Make a landing page for a made-up bicycle repair business.',
    'Build a website for a new bakery brand.',
  ]) assert.equal(needsProof(brief), true, brief);
});

test('supplied or retained identities and existing site work do not imply new marks', () => {
  for (const brief of [
    'Build a website for an invented café using the attached logo.',
    'Design a fictional bakery site. The wordmark is provided.',
    'Build a fictional shop with the supplied visual identity.',
    'Build a site for a fictional bookstore. Logo attached.',
    'Build a website for a fictional shop. Use the provided brand mark.',
    'Build a site for a fictional shop. Use the attached brand kit.',
    'Design a site for a fictional cafe. Reuse their brand guidelines.',
    'Create a fictional shop website with the logo I provided.',
    'Redesign the fictional shop website but keep the existing mark.',
    'Build a website for a fictional shop. Do not redesign our logo.',
    'Build a fictional shop website. Do not create a new logo.',
    'Design a site for a fictional shop. Don’t create a new logo.',
    'Redesign our brand website.',
    'Build a homepage for our existing brand.',
    'Rebuild our site. Do not rebrand.',
    'Build a new website for our Toronto doughnut shop.',
    'Add fictional reviews to the existing shop website.',
    'Polish the fictional bakery site.',
    'Fix only logo spacing.',
    'Build a fictional shop site. We do not need a logo.',
    'Build a fictional shop site. We need a logo size adjustment.',
    'Build a fictional shop site. We want a logo provided by our team.',
  ]) assert.equal(needsProof(brief), false, brief);
});

test('explicit logo and identity work still needs proof', () => {
  for (const brief of [
    'Design a website and logo for a new bakery.',
    'Design a logo for a bakery. Do not use a stock logo.',
    'Create a logo for a cafe. Logo size should work at 16px.',
    'Create a visual identity for a publisher without a script logo.',
    'Redesign our bakery website and replace the current logo.',
    'Design a bakery website, including a redesign of our logo.',
    'Polish the site and design a new logo.',
    'Create a visual identity for a cafe.',
    'Design an identity for a new shop and keep the shop name.',
    'Rebrand a bicycle shop.',
  ]) assert.equal(needsProof(brief), true, brief);
});

for (const brief of [
  'We need a logo for our bakery. Logo size must work at 16px.',
  'We need a new logo for our bakery. Logo alignment matters.',
  'Our bakery needs a logo. Do not use a stock logo.',
  'I want a logo for my cafe, not a generic logo.',
  'Build a website and a logo for my cafe. Use a serif logo.',
  'Design me a logo. Use no script logo.',
  'Make our bakery a logo. Logo spacing should be generous.',
  'Build a site for a fictional shop. We have no logo.',
]) {
  test(brief, () => {
    const job = createJobTemplate({ brief });
    assert.equal(job.creation.isNewBrand, true);
    assert.equal(needsNewMark(job), true);
  });
}

test('a description of the requested logo does not remove proof', () => {
  for (const adjective of ['simple', 'original', 'custom', 'modern']) {
    assert.equal(needsProof(`We need a ${adjective} logo for our bakery website. Logo size must work at 16px.`), true);
    assert.equal(needsProof(`Design a ${adjective} logo for our bakery. Use the logo in the header.`), true);
  }
});

test('a mark request may have several modifiers but must not imply replacing supplied artwork', () => {
  assert.equal(needsProof('We need a simple, modern logo for our bakery website. Use the logo in the header.'), true);
  assert.equal(needsProof('Design a playful logo for our bakery. Logo size must work at 16px.'), true);
  assert.equal(needsProof('Design a website using the supplied logo.'), false);
});

test('conjunctions preserve the difference between a supplied and requested logo', () => {
  assert.equal(needsProof('Design a simple and playful logo for our bakery. Use the logo in the header.'), true);
});

test('commas in descriptions of supplied marks do not imply new artwork', () => {
  assert.equal(needsProof('Use the attached simple, modern logo in the header.'), false);
});

test('a site request followed by a logo retention instruction preserves the mark', () => {
  assert.equal(needsProof('Design a website and keep logo unchanged for our bakery.'), false);
  assert.equal(needsProof('Create a homepage and reuse logo from our current site for our bakery.'), false);
});
