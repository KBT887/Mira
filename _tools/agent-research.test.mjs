import test from 'node:test';
import assert from 'node:assert/strict';
import { buildModernReferencePack } from './lib/reference-sources.mjs';
import { agentResearch } from './lib/agent-research.mjs';

const references = () => buildModernReferencePack('Android checkout like Vercel', {
  libraryDbPath: '', uiCatalogPath: '', openUiPath: '', designMdPath: '',
});

test('references retain manual Mobbin searches and distinguish missing clones from online matches', () => {
  const pack = references();
  const short = agentResearch('references', pack);
  assert.deepEqual(short.mobbin, pack.mobbinAndGalleries.mobbinMcp.queries);
  assert.equal(short.mobbin[0].tool, null);
  assert.equal(short.localLibrary.configured, false);
  assert.equal(short.interactionReferences.configured, false);
  assert.equal(short.brandDesignSystems.configured, false);
  assert.equal(short.brandDesignSystems.entries[0].sourceUrl, 'https://vercel.com/design.md');
  assert.equal(short.uiLibraries.catalogSource, null);
  assert.deepEqual(short.uiLibraries.recommended, pack.uiLibraries.recommended.map(r => r.name));
  assert.ok(JSON.stringify(short).length < JSON.stringify(pack).length / 2);
});

test('references keep ranked unique locators without dumping database text or changing the pack', () => {
  const pack = references();
  const entries = Array.from({ length: 8 }, (_, i) => ({
    source: 'gallery', title: 'Moon', url: 'https://example.test/' + 'long/'.repeat(30) + i,
    thumbPath: i + '.webp', thumbExists: true, description: 'dump'.repeat(500),
  }));
  entries[0].title = 'Moon Observatory ' + 'dump'.repeat(500);
  pack.localLibrary = { configured: true, dbPath: 'library.db', entries: [entries[0], ...entries] };
  const guide = { code: '000001', title: 'Picker', guide: 'guide.md', recording: 'clip.mp4' };
  pack.interactionReferences = { configured: true, entries: [guide] };
  const before = structuredClone(pack);
  const short = agentResearch('references', pack);
  assert.deepEqual(short.localLibrary.entries.map(e => e.url), entries.map(e => e.url));
  assert.equal(short.localLibrary.entries[0].thumbPath, '0.webp');
  assert.match(short.localLibrary.entries[0].title, /^Moon Observatory/);
  assert.deepEqual(short.interactionReferences.entries, [guide]);
  assert.doesNotMatch(JSON.stringify(short), /(?:dump){50}/);
  assert.deepEqual(pack, before);
});

test('all-failed runs and source errors remain explicit', () => {
  const result = { ok: false, succeeded: 0, count: 1, sites: [{ ok: false, url: 'a', error: 'Timeout' }] };
  assert.deepEqual(agentResearch('benchmark', result), result);
  const pack = references();
  pack.uiLibraries.error = 'Catalog unavailable';
  assert.equal(agentResearch('references', pack).uiLibraries.error, pack.uiLibraries.error);
});

test('benchmark keeps every outcome, redirect, observation and fallback error without page dumps', () => {
  const site = {
    ok: true, url: 'https://example.test/a', finalUrl: 'https://example.test/b', status: 200,
    engine: 'playwright-chromium', untrustedData: true, screenshots: { mobile: '390.png' },
    whyItWorksSignals: ['Display-to-body scale: 3x (48px vs 16px)', 'Mobile 390px overflow: 0px'],
    firstFold: { h1Text: 'dump', primaryCtas: [] }, typography: { h1: { fontFamily: 'dump' } },
  };
  const failed = { ok: false, url: 'https://example.test/c', error: 'HTTP 403', status: 403 };
  const fallback = { ok: true, url: failed.url, engine: 'scrapling-fallback', playwrightError: 'Timeout',
    firstFold: { subheadText: 'dump', primaryCtas: ['Book'] }, screenshots: {} };
  const result = { ok: true, count: 3, succeeded: 2, sites: [site, failed, fallback] };
  const short = agentResearch('benchmark', result);
  assert.equal(short.succeeded, 2);
  assert.deepEqual(short.sites.map(s => s.url), result.sites.map(s => s.url));
  assert.deepEqual(short.sites[1], failed);
  assert.equal(short.sites[2].playwrightError, 'Timeout');
  assert.equal(short.sites[2].cta, 'Book');
  assert.equal(short.sites[0].untrustedData, true);
  assert.equal(short.sites[0].finalUrl, site.finalUrl);
  assert.deepEqual(short.sites[0].screenshots, site.screenshots);
  assert.deepEqual(short.sites[0].whyItWorksSignals, site.whyItWorksSignals);
  assert.doesNotMatch(JSON.stringify(short), /dump/);
});
