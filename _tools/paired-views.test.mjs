import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { checkFinalGate } from './lib/final-gate.mjs';
import { verifyPrint, writePrintReceipt } from './lib/print-verify.mjs';
import { verifyStatic, writeReceipt } from './lib/verify.mjs';
import { makeTempDir, makeCompleteHeavyJob, pngChunk, writePngFile } from './phase4-fixture.mjs';

function setup(t) {
  const dir = makeTempDir(t, 'mira-paired-');
  const { job } = makeCompleteHeavyJob(t, dir);
  const slots = job.finalGate.directions.filter(({ status }) => status === 'pass');
  const png = (name, width, height, shade = 90) => writePngFile(path.join(dir, name + '.png'), { width, height, shade });
  const views = slots.map((slot, i) => {
    const pair = [png(i + '-phone', 390, 240, 90 + i), png(i + '-wide', 1000, 240, 90 + i)];
    slot.renderPaths.push(...pair);
    return pair;
  });
  return { job, slots, dir, png, views };
}

const strict = { requirePairedViews: true };

test('Stage 6 accepts distinct DOM pairs and requires them when winner polish is required', (t) => {
  const { job, slots } = setup(t);
  assert.equal(checkFinalGate(job, strict).ok, true);
  slots[0].renderPaths.pop();
  const relaxed = checkFinalGate(job);
  assert.equal(relaxed.ok, true);
  assert.equal(relaxed.summary.pairedViewsChecked, false);
  job.creation.polish = { required: true };
  assert.match(checkFinalGate(job).failures.join('\n'), /paired mobile\+desktop/);
});

for (const kind of ['text', 'sheet', 'invalid PNG', 'tiny PNG', 'skeleton']) {
  test('Stage 6 rejects ' + kind + ' as pair evidence', (t) => {
    const { job, slots, dir, png } = setup(t);
    const paths = slots[0].renderPaths;
    const mobile = paths.at(-2);
    if (kind === 'text') {
      const text = path.join(dir, 'mobile-desktop.txt');
      fs.writeFileSync(text, 'Proof');
      paths.splice(-2, 2, text);
    } else if (kind === 'sheet') {
      paths.splice(-2, 2, png('renamed-sheet', 1900, 240));
    } else if (kind === 'invalid PNG') {
      const bytes = fs.readFileSync(mobile);
      bytes[24] = 3;
      bytes.writeUInt32BE(zlib.crc32(bytes.subarray(12, 29)), 29);
      fs.writeFileSync(mobile, bytes);
    } else if (kind === 'tiny PNG') {
      paths.splice(-2, 1, png('tiny', 390, 239));
    } else {
      fs.copyFileSync(mobile, slots[0].skeletonPath);
    }
    assert.match(checkFinalGate(job, strict).failures.join('\n'), /paired mobile\+desktop/);
  });
}

test('Stage 6 derives the proof lane from the director and refuses a conflicting declaration', (t) => {
  const { job } = setup(t);
  for (const proofLane of ['unknown', 'native', 'raster']) {
    job.director.proofLane = proofLane;
    assert.match(checkFinalGate(job, strict).failures.join('\n'), /proofLane/);
  }
});

test('Stage 6 detects both shared paths and re-encoded screenshots across directions', (t) => {
  const { job, slots, png, views } = setup(t);
  slots[1].renderPaths.push(views[0][0]);
  assert.match(checkFinalGate(job, strict).failures.join('\n'), /Duplicate PNG/);
  slots[1].renderPaths.pop();
  const copiedPixels = png('copy', 390, 240);
  const original = fs.readFileSync(copiedPixels);
  const chunk = pngChunk('tEXt', Buffer.from('Comment\0Different PNG metadata'));
  fs.writeFileSync(copiedPixels, Buffer.concat([original.subarray(0, 33), chunk, original.subarray(33)]));
  assert.notDeepEqual(fs.readFileSync(copiedPixels), fs.readFileSync(views[0][0]));
  slots[1].renderPaths.splice(-2, 1, copiedPixels);
  assert.match(checkFinalGate(job, strict).failures.join('\n'), /Duplicate PNG/);
});

test('Stage 6 requires a thumbnail alongside a verified full-resolution raster', async (t) => {
  const { job, slots, dir, png } = setup(t);
  job.director.id = 'print';
  job.director.proofLane = 'raster';
  for (const [i, slot] of slots.entries()) {
    const full = png(i + '-full', 1200, 1800, 98 + i);
    slot.proofPath = path.join(dir, i + '-print.json');
    writePrintReceipt(await verifyPrint(full), slot.proofPath);
    slot.renderPaths = [full];
  }
  assert.match(checkFinalGate(job, strict).failures.join('\n'), /thumbnail/);
  for (const [i, slot] of slots.entries()) slot.renderPaths.push(png(i + '-thumb', 240, 160, 98 + i));
  const result = checkFinalGate(job, strict);
  assert.equal(result.ok, true, result.failures.join('\n'));
});

test('Stage 6 requires distinct 320px and 390px native phone captures', (t) => {
  const { job, slots, png } = setup(t);
  job.director.id = 'mobile';
  job.director.proofLane = 'native';
  assert.match(checkFinalGate(job, strict).failures.join('\n'), /320px and 390px/);
  for (const [i, slot] of slots.entries()) slot.renderPaths.push(png(i + '-small-phone', 320, 240, 90 + i));
  const result = checkFinalGate(job, strict);
  assert.equal(result.ok, true, result.failures.join('\n'));
});

test('Stage 6 rejects a valid light-only full receipt', (t) => {
  const { job, slots } = setup(t);
  const proofPath = slots[0].proofPath;
  const receipt = JSON.parse(fs.readFileSync(proofPath, 'utf8'));
  receipt.browser.requestedScheme = 'light';
  delete receipt.browser.schemes.dark;
  writeReceipt(receipt, proofPath);
  for (const options of [{}, strict]) {
    assert.match(checkFinalGate(job, options).failures.join('\n'), /scheme|dark/i);
  }
});

test('Stage 6 strict DOM proof rejects a static-only receipt even with valid screenshots', (t) => {
  const { job, slots } = setup(t);
  const proofPath = slots[0].proofPath;
  const { target } = JSON.parse(fs.readFileSync(proofPath, 'utf8'));
  writeReceipt(verifyStatic(target), proofPath);
  assert.equal(checkFinalGate(job).ok, true);
  assert.match(checkFinalGate(job, strict).failures.join('\n'), /browser/i);
});
