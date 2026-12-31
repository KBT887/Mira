import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { PNG_SIGNATURE, sha256 as hash, pngChunk, makeChecklist } from './phase4-fixture.mjs';
import * as craft from './lib/craft-polish.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mira-craft-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
function png(width, height, extra = '', surplus = 0) {
  const file = path.join(dir, [width, height, extra, surplus].join('-') + '.png');
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  const raw = Buffer.alloc((width + 1) * height + surplus);
  if (extra !== 'blAn') raw.fill(128, 1, 1 + width);
  fs.writeFileSync(file, Buffer.concat([
    PNG_SIGNATURE, pngChunk('IHDR', header),
    extra ? pngChunk(extra, Buffer.alloc(0)) : Buffer.alloc(0),
    pngChunk('IDAT', zlib.deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0)),
  ]));
  return file;
}
const mobile = png(300, 240);
const desktop = png(1000, 240);
const artifactPath = path.join(dir, 'winner.html');
fs.writeFileSync(artifactPath, 'winner');
function check(overrides = {}, director = { id: 'web' }, targetFiles = artifactPath) {
  return craft.checkPolish({ director, creation: { targetFiles, polish: {
    passesUsed: 1, verdict: 'pass', keepsPreserved: true, inspectedViews: [mobile, desktop],
    artifactPath, beforeArtifactSha256: hash('winner'), afterArtifactSha256: hash('winner'),
    checklist: makeChecklist(),
    defectsFound: [], cleanEvidence: 'The reserve button sits below the title at 300px.', ...overrides,
  } } });
}

test('accepts matching file and target list', () => {
  assert.equal(check().ok, true);
  assert.equal(check({}, undefined, [mobile, artifactPath]).ok, true);
});
test('requires live artifact', () => assert.equal(check({ artifactPath: undefined }).ok, false));
test('rejects unrelated matching hash', () => assert.equal(check({}, undefined, desktop).ok, false));
test('director overrides cannot relax DOM proof', () => {
  const result = check({ inspectedViews: [mobile] }, { id: 'web', proofLane: 'native' });
  assert.match(result.failures.join(' '), /proofLane.*desktop PNG/);
});
test('rejects token dimensions', () => {
  for (const inspectedViews of [[png(299, 240), desktop], [mobile, png(1000, 239)]])
    assert.equal(check({ inspectedViews }).ok, false);
});
test('raster requires thumbnail and full size', () => {
  const print = { id: 'print' };
  assert.equal(check({ inspectedViews: [png(240, 160), png(501, 160)] }, print).ok, true);
  assert.equal(check({ inspectedViews: [desktop, png(501, 160)] }, print).ok, false);
});
test('native needs both documented phone widths', () => {
  const native = { id: 'mobile' };
  const phone = png(390, 240);
  assert.equal(check({ inspectedViews: [png(320, 240), phone] }, native).ok, true);
  assert.equal(check({ inspectedViews: [phone] }, native).ok, false);
  assert.equal(check({ inspectedViews: [png(1, 1)] }, native).ok, false);
});
for (const cleanEvidence of ['Looks good to me overall and very clean', 'No issues found on mobile or desktop',
  'All seven checks passed with no defects', 'a'.repeat(30)]) {
  test('rejects generic evidence ' + cleanEvidence, () => assert.equal(check({ cleanEvidence }).ok, false));
}
test('rejects filler in defect descriptions', () => {
  const defect = { checkId: 'mobileHeaderOrder', viewport: '300px', observation: 'aaaaaaaaaa',
    fixApplied: 'Moved the reserve button below the title.', verified: true };
  assert.equal(check({ beforeArtifactSha256: hash('before'), defectsFound: [defect] }).ok, false);
});
test('digest covers decoded RGBA, independent of ancillary chunks', () => {
  const rgba = Buffer.alloc(300 * 240 * 4, Buffer.from([0, 0, 0, 255]));
  rgba.fill(Buffer.from([128, 128, 128, 255]), 0, 300 * 4);
  assert.deepEqual(craft.inspectProofPng(png(300, 240, 'aaAa')), { width: 300, height: 240, digest: hash(rgba) });
});
test('rejects unknown critical chunks in both paths', () => {
  const bad = png(300, 240, 'ABCD');
  assert.throws(() => craft.composeViewportSheet(bad, desktop, path.join(dir, 'bad.png')), /critical/);
  assert.equal(check({ inspectedViews: [bad, desktop] }).ok, false);
});
test('polish limits inflation to declared scanlines', () => {
  const result = check({ inspectedViews: [png(300, 240, '', 1000000), desktop] });
  assert.match(result.failures.join(' '), /failed to inflate/);
});
test('never replaces existing output or hardlinked input', () => {
  const out = path.join(dir, 'linked.png');
  fs.linkSync(mobile, out);
  assert.throws(() => craft.composeViewportSheet(mobile, desktop, out));
  assert.equal(fs.statSync(out).ino, fs.statSync(mobile).ino);
});
test('only writes PNG output', () => {
  assert.throws(() => craft.composeViewportSheet(mobile, desktop, path.join(dir, 'job.json')), /png/i);
});
test('refuses repository output before creating directories', t => {
  t.mock.method(fs, 'mkdirSync', () => assert.fail('attempted repository write'));
  assert.throws(() => craft.composeViewportSheet(mobile, desktop, path.join(import.meta.dirname, 'private.png')), /outside/);
});

test('a presentation sheet cannot stand in for a desktop source', () => {
  const sheet = path.join(dir, 'winner-sheet.png');
  craft.composeViewportSheet(mobile, desktop, sheet);
  assert.equal(check({ inspectedViews: [mobile, sheet] }).ok, false);
});

test('a blank screenshot is not a rendered view', () => {
  assert.equal(check({ inspectedViews: [png(300, 240, 'blAn'), desktop] }).ok, false);
});

test('directory proof binds the actual browser entry, never an unrelated sibling', () => {
  const index = path.join(dir, 'index.html');
  fs.copyFileSync(artifactPath, index);
  assert.equal(check({ artifactPath: index }, undefined, dir).ok, true);
  assert.equal(check({}, undefined, dir).ok, false);
});
