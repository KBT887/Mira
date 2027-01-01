import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeTempDir } from './temp-fixture.mjs';
import { buildModernReferencePack, parseUiCatalogMarkdown, selectUiLibraries } from './lib/reference-sources.mjs';
import { agentResearch } from './lib/agent-research.mjs';

test('embedded sites survive missing lists and rank by brief before limiting', () => {
  const pack = buildModernReferencePack('Live charts and pricing pages for a SaaS dashboard', {
    stack: 'react', uiCatalogPath: 'missing-list.md', libraryDbPath: '', openUiPath: '', designMdPath: '',
  });
  const ui = pack.uiLibraries;
  assert.equal(ui.catalogSource, null);
  assert.ok(ui.warnings.length);
  assert.ok(ui.embeddedTotal >= 79);
  assert.equal(new Set(ui.directory.map(row => row.url)).size, ui.embeddedTotal);
  assert.ok(ui.directory.every(row => row.url.startsWith('https://') && row.type));
  assert.equal(ui.catalogMatches[0].name, 'Liveline');
  assert.equal(ui.inspiration[0].name, 'pricingpages.design');
  assert.ok(!ui.inspiration.some(row => row.type === 'Template store'));
  assert.ok(!ui.inspiration.some(row => row.type.includes('spatial portfolio')));
  assert.ok(ui.catalogMatches.every(row => !/gallery|template|showcase/i.test(row.type)));
  const short = agentResearch('references', pack).uiLibraries;
  assert.equal(short.directory, undefined);
  assert.equal(short.inspiration[0].url, ui.inspiration[0].url);
});

test('only stack-compatible code is offered for direct use', () => {
  const html = selectUiLibraries({ brief: 'GSAP scroll timelines and React Bits', uiCatalogPath: '' });
  assert.equal(html.catalogMatches[0].name, 'GSAP');
  assert.ok(html.catalogMatches.every(row => row.plainHtmlUsable));
  assert.ok(!html.catalogMatches.some(row => row.name === 'Paper Shaders'));
  const react = selectUiLibraries({ brief: 'command menus', stack: 'react', uiCatalogPath: '' });
  assert.equal(react.catalogMatches[0].name, 'cmdk');
});

test('both list formats merge by host and path, dropping unsafe protocols and private notes', t => {
  const root = makeTempDir(t, 'mira-lists-');
  const table = join(root, 'table.md');
  const bullets = join(root, 'bullets.md');
  writeFileSync(table, [
    '| [Waves](https://waves.test) | Component ripples | React | No | Check | Verify |',
    '| [Bad](javascript:alert) | Effect | CSS | Yes | Check | Verify |',
  ].join('\n'));
  writeFileSync(bullets, [
    '## Inspiration galleries',
    '- www.waves.test/, examples',
    '- waves.test/motion, animations',
    '- [Lab](https://lab.test), navigation',
    '- [Bad](file:///private.test), local',
    '- Grid, https://grid.test, forms, React, notes in source.md PRIVATE_MARKER',
  ].join('\n'));
  const uiCatalogPath = [table, bullets].join(';');
  const rows = parseUiCatalogMarkdown(uiCatalogPath);
  assert.deepEqual(rows.map(row => row.url).sort(), ['https://grid.test', 'https://lab.test', 'https://waves.test', 'https://waves.test/motion']);
  assert.doesNotMatch(JSON.stringify(rows), /private/);
  const ui = selectUiLibraries({ brief: 'ripples', stack: 'react', uiCatalogPath });
  assert.equal(ui.catalogTotal, 4);
  assert.equal(ui.directory.length, ui.embeddedTotal + 4);
  assert.equal(ui.catalogMatches[0].name, 'Waves');
});

test('an unlabelled gallery or React-only bullet cannot become an HTML recommendation', t => {
  const uiCatalogPath = join(makeTempDir(t, 'mira-bullet-'), 'local.md');
  writeFileSync(uiCatalogPath, [
    '- Gallery, https://photo.test, gallery of photo cards, any',
    '- Photo, https://tiles.test, photo cards, React only (plain CSS)',
  ].join('\n'));
  const ui = selectUiLibraries({ brief: 'photo cards', uiCatalogPath });
  assert.ok(!ui.catalogMatches.some(row => row.url.endsWith('.test')));
  assert.ok(ui.inspiration.some(row => row.url === 'https://photo.test'));
});
