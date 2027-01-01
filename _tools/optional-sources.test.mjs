import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { agentResearch } from './lib/agent-research.mjs';
import { buildModernReferencePack } from './lib/reference-sources.mjs';
import { makeTempDir } from './temp-fixture.mjs';

const disabled = { libraryDbPath: '', openUiPath: '', designMdPath: '', uiCatalogPath: '' };
const sources = ['localLibrary', 'interactionReferences', 'brandDesignSystems', 'uiLibraries'];
const brief = 'Checkout dashboard like Vercel';

function checkSources(pack, expected) {
  const agent = agentResearch('references', pack);
  for (const [source, pattern] of Object.entries(expected)) {
    const { warnings } = pack[source];
    assert.ok(Array.isArray(warnings) && warnings.length > 0, source);
    assert.ok(warnings.every(warning => typeof warning === 'string' && warning.trim()), source);
    if (pattern) assert.match(warnings.join(' '), pattern, source);
    assert.deepEqual(agent[source].warnings, warnings, source);
  }
  for (const result of [pack, agent]) {
    assert.ok(result.brandDesignSystems.entries.some(entry => entry.brand === 'Vercel'));
    assert.ok(result.uiLibraries.embeddedTotal >= 79);
  }
}

test('explicitly disabled optional sources report unset paths and retain bundled references', () => {
  checkSources(buildModernReferencePack(brief, disabled),
    Object.fromEntries(sources.map(source => [source, /not set/i])));
});

test('missing optional sources report missing paths and retain bundled references', t => {
  const missing = join(makeTempDir(t, 'mira-missing-sources-'), 'missing');
  checkSources(buildModernReferencePack(brief, {
    ...disabled, libraryDbPath: missing, openUiPath: missing, designMdPath: missing,
  }), { localLibrary: /missing/i, interactionReferences: /missing/i, brandDesignSystems: /missing/i });
});

test('malformed optional sources warn and retain bundled references', t => {
  const root = makeTempDir(t, 'mira-invalid-sources-');
  const libraryDbPath = join(root, 'library.db');
  const uiCatalogPath = join(root, 'ui-libraries.md');
  mkdirSync(join(root, 'guides'));
  writeFileSync(libraryDbPath, 'invalid database');
  writeFileSync(uiCatalogPath, '# No catalog entries');
  writeFileSync(join(root, 'guides', 'index.json'), '{');
  writeFileSync(join(root, 'README.md'), '# No design systems');
  checkSources(buildModernReferencePack(brief, {
    libraryDbPath, uiCatalogPath, openUiPath: root, designMdPath: root,
  }), Object.fromEntries(sources.map(source => [source, null])));
});

function thumbnailFixture(t) {
  const root = makeTempDir(t, 'mira-old-library-');
  const libraryDbPath = join(root, 'library.db');
  const valid = join(root, 'preview.png');
  const empty = join(root, 'empty.png');
  writeFileSync(valid, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aOioAAAAASUVORK5CYII=', 'base64'));
  writeFileSync(empty, '');
  const db = new DatabaseSync(libraryDbPath);
  try {
    db.exec('CREATE TABLE designs (title TEXT, category TEXT, source TEXT, url TEXT, description TEXT, tags TEXT, thumb_path TEXT, first_seen TEXT)');
    const insert = db.prepare("INSERT INTO designs VALUES ('Checkout dashboard', 'website', 'fixture', ?, '', '', ?, ?)");
    const thumbnails = [
      ['valid', valid], ['missing', join(root, 'missing.png')],
      ['empty', empty], ['directory', root], ['absent', null],
    ];
    thumbnails.forEach(([name, thumbnail], index) =>
      insert.run(`https://example.com/${name}`, thumbnail, `2026-01-0${index + 1}`));
  } finally {
    db.close();
  }
  return { libraryDbPath, valid };
}

test('a tied match with a nonempty thumbnail wins before applying the result limit on an older DB', t => {
  const { libraryDbPath, valid } = thumbnailFixture(t);
  const pack = buildModernReferencePack(brief, { ...disabled, libraryDbPath, limit: 1 });
  for (const result of [pack, agentResearch('references', pack)]) {
    assert.equal(result.localLibrary.entries.length, 1);
    const [entry] = result.localLibrary.entries;
    assert.equal(entry.url, 'https://example.com/valid');
    assert.equal(entry.thumbExists, true);
    assert.equal(entry.thumbPath, valid);
  }
});

test('CLI uses the private backup for a missing default DB but respects an explicit override', t => {
  const { libraryDbPath } = thumbnailFixture(t);
  const missing = libraryDbPath + '.missing';
  const env = { ...process.env, MIRA_DESIGN_LIBRARY_DB: missing, MIRA_DESIGN_LIBRARY_BACKUP: libraryDbPath,
    MIRA_OPEN_UI_PATH: '', MIRA_DESIGN_MD_PATH: '', MIRA_UI_LIBRARIES_PATH: '', MIRA_UI_LIBRARIES_EXTRA_PATHS: '' };
  const lookup = (...args) => JSON.parse(execFileSync(process.execPath,
    ['_tools/mira.mjs', 'references', brief, ...args], { env, encoding: 'utf8' })).localLibrary;
  const fallback = lookup();
  assert.equal(fallback.dbPath, libraryDbPath);
  assert.match(fallback.warnings.join(' '), /backup/i);
  assert.equal(lookup('--library-db', missing).configured, false);
});

test('unavailable thumbnails keep the original page URL and report availability honestly', t => {
  const { libraryDbPath } = thumbnailFixture(t);
  const pack = buildModernReferencePack(brief, { ...disabled, libraryDbPath });
  const agent = agentResearch('references', pack);
  for (const name of ['missing', 'empty', 'directory', 'absent']) {
    const url = `https://example.com/${name}`;
    assert.equal(pack.localLibrary.entries.find(entry => entry.url === url)?.thumbExists, false, name);
    const entry = agent.localLibrary.entries.find(entry => entry.url === url);
    assert.equal(entry?.thumbExists, false, name);
    assert.equal(entry.thumbPath, null, name);
  }
});
