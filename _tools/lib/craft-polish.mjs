/**
 * Craft polish pass: render checklist, viewport contact sheet, polish packet and polish gate.
 * Do not import gates.mjs or final-gate.mjs here (cycle risk).
 */
import fs from 'node:fs';
import path from 'node:path';
import { sha256Buffer } from './verify.mjs';
import zlib from 'node:zlib';
import { PNG_SIGNATURE, PNG_CHANNELS, unfilterPng } from './png.mjs';
import { packetContext, routeJob, isBoilerplateTell, normId, resolveScope } from './director.mjs';
import { DIRECTORS } from './routing.cjs';
import { assertOutsideRepo } from './decoy-pool.mjs';

export const CRAFT_POLISH_CHECKLIST = [
  {
    id: 'mobileHeaderOrder',
    label: 'Mobile header order',
    question: 'Brand/title leads above or inline with primary CTA on 390px (never a CTA button sitting above the brand/title).',
  },
  {
    id: 'zeroCollisionsAndClipping',
    label: 'Zero collisions and clipping',
    question: 'Check the longest labels and every crop on its final background at 1x and 2x. Look for clipped edges, seams, halos, stray pixels and overlapping controls.',
  },
  {
    id: 'balanceAndNoDeadVoids',
    label: 'Balance and no dead voids',
    question: 'Does spacing lead the eye toward the task? Keep intentional empty space. Find detached labels or unreadable details.',
  },
  {
    id: 'authorityAndUrgencySeparation',
    label: 'Authority and urgency separation',
    question: 'Can people distinguish an urgent warning from a selection? Are actions available only when they work?',
  },
  {
    id: 'breathingRoomAndFocalThesis',
    label: 'Breathing room and focal thesis',
    question: 'Follow the same choice from opening to result. Where does the chosen idea help? Reject a generic middle step, a switch in medium or a detail that contradicts the source.',
  },
  {
    id: 'zeroRedundantLabels',
    label: 'Zero redundant labels',
    question: 'No time, status, or metadata repeated twice in the same row/card.',
  },
  {
    id: 'typographyAndSingleElevation',
    label: 'Typography and single elevation',
    question: 'Does the type suit this subject and hold up with the longest real names, prices and scripts? Remove decorative layers that obscure hierarchy.',
  },
];

export const MAX_POLISH_PASSES = 2;

const MAX_DIMENSION = 8192;
const MAX_PIXELS = 32_000_000;
const HEX64 = /^[0-9a-f]{64}$/;

const isPlainObject = (v) => v !== null && typeof v === 'object'
  && [Object.prototype, null].includes(Object.getPrototypeOf(v));
const isFile = (p) => {
  try { return fs.statSync(p).isFile(); } catch { return false; }
};

// divergence.mjs decodePng returns luminance only, so compositing needs its own RGBA decode.
function decodeRgba(buf, label) {
  const fail = (msg) => { throw new Error(`${label}: ${msg}`); };
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) fail('invalid PNG signature.');

  let offset = 8;
  let ihdr = null;
  let palette = null;
  let trns = null;
  let isSheet = false;
  let sawIend = false;
  let endedData = false;
  const idat = [];
  while (offset < buf.length && !sawIend) {
    if (offset + 12 > buf.length) fail('truncated PNG chunk header.');
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('latin1', offset + 4, offset + 8);
    const dataEnd = offset + 8 + length;
    if (dataEnd + 4 > buf.length) fail(`truncated PNG chunk "${type}".`);
    if (zlib.crc32(buf.subarray(offset + 4, dataEnd)) !== buf.readUInt32BE(dataEnd)) fail(`bad CRC on PNG chunk "${type}".`);
    const data = buf.subarray(offset + 8, dataEnd);
    if (!/^[a-zA-Z]{2}[A-Z][a-zA-Z]$/.test(type)) fail('invalid PNG chunk name.');
    if (idat.length && type !== 'IDAT') endedData = true;
    if (!ihdr && type !== 'IHDR') fail('IHDR must be the first PNG chunk.');
    if (type === 'miSH') isSheet = true;
    if (type === 'IHDR') {
      if (ihdr || length !== 13) fail('invalid PNG IHDR chunk.');
      ihdr = data;
    } else if (type === 'PLTE') {
      if (palette || trns || idat.length || [0, 4].includes(ihdr[9]) || !length || length % 3 !== 0 || length > 768) fail('invalid PNG PLTE chunk.');
      palette = data;
    } else if (type === 'tRNS') {
      if (trns || idat.length || !length || [4, 6].includes(ihdr[9])
        || (ihdr[9] === 3 && (!palette || length > palette.length / 3))) fail('invalid PNG tRNS chunk.');
      trns = data;
    } else if (type === 'IDAT') {
      if (endedData || idat.length >= 65536) fail('invalid or excessive PNG IDAT chunks.');
      idat.push(data);
    } else if (type === 'IEND') {
      if (length || dataEnd + 4 !== buf.length) fail('invalid PNG IEND or trailing data.');
      sawIend = true;
    } else if (/^[A-Z]/.test(type)) {
      fail(`unknown critical PNG chunk "${type}".`);
    }
    offset = dataEnd + 4;
  }
  if (!ihdr) fail('PNG missing IHDR chunk.');
  if (!sawIend) fail('PNG missing IEND chunk.');

  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const [bitDepth, colorType, compression, filterMethod, interlace] = ihdr.subarray(8, 13);
  if (!width || !height) fail(`invalid PNG dimensions (${width}x${height}).`);
  if (width > MAX_DIMENSION || height > MAX_DIMENSION || width * height > MAX_PIXELS) {
    fail(`PNG dimensions ${width}x${height} exceed the ${MAX_DIMENSION}px / ${MAX_PIXELS} pixel cap.`);
  }
  if (interlace !== 0) fail('interlaced PNGs are not supported.');
  if (compression !== 0 || filterMethod !== 0) fail('unsupported PNG compression or filter method.');
  if (bitDepth !== 8) fail(`unsupported PNG bit depth ${bitDepth} (expected 8).`);
  const bpp = PNG_CHANNELS[colorType];
  if (!bpp) fail(`unsupported PNG color type ${colorType}.`);
  if (colorType === 3 && !palette) fail('indexed PNG missing PLTE chunk.');
  if (trns && ((colorType === 0 && trns.length !== 2) || (colorType === 2 && trns.length !== 6))) fail('invalid PNG tRNS chunk.');
  if (!idat.length) fail('PNG missing IDAT image data.');

  const stride = width * bpp;
  const expected = height * (stride + 1);
  let inflated;
  try {
    const compressed = Buffer.concat(idat);
    const result = zlib.inflateSync(compressed, { maxOutputLength: expected, info: true });
    if (result.engine.bytesWritten !== compressed.length) fail('trailing compressed data.');
    inflated = result.buffer;
  } catch (err) {
    fail(`PNG image data failed to inflate (${err.message}).`);
  }
  if (inflated.length !== expected) fail(`inflated PNG size mismatch (got ${inflated.length}, expected ${expected}).`);

  const raw = unfilterPng(inflated, height, stride, bpp, type => fail(`invalid PNG scanline filter type ${type}.`));

  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const p = i * bpp;
    let r = raw[p];
    let g = r;
    let b = r;
    let a = 255;
    if (colorType === 2 || colorType === 6) {
      g = raw[p + 1];
      b = raw[p + 2];
      if (colorType === 6) a = raw[p + 3];
      else if (trns && r === trns[1] && g === trns[3] && b === trns[5]) a = 0;
    } else if (colorType === 3) {
      const at = r * 3;
      if (at >= palette.length) fail(`PNG palette index ${r} out of range.`);
      if (trns && r < trns.length) a = trns[r];
      [r, g, b] = [palette[at], palette[at + 1], palette[at + 2]];
    } else if (colorType === 4) {
      a = raw[p + 1];
    } else if (trns && r === trns[1]) {
      a = 0;
    }
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = a;
  }
  return { width, height, rgba, isSheet };
}

function readPng(file, label) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 128 * 1024 * 1024) throw new Error(`${label}: expected a regular PNG up to 128 MiB.`);
  return decodeRgba(fs.readFileSync(file), label);
}

export function inspectProofPng(file) {
  const { width, height, rgba, isSheet } = readPng(file, file);
  if (isSheet) throw new Error('A presentation sheet cannot establish source render proof.');
  const pixels = new Uint32Array(rgba.buffer, rgba.byteOffset, width * height);
  if (pixels.every(pixel => pixel === pixels[0]) || pixels.every((_, i) => rgba[4 * i + 3] === 0)) {
    throw new Error('A blank PNG cannot establish visual proof.');
  }
  return { width, height, digest: sha256Buffer(rgba) };
}

function pngChunk(type, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(zlib.crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

function encodeRgba(width, height, rgba) {
  const stride = width * 4;
  const rows = Buffer.alloc(height * (stride + 1)); // filter byte 0 on every row
  for (let y = 0; y < height; y++) rgba.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('miSH', Buffer.alloc(0)), // Private ancillary sheet marker, no source data.
    pngChunk('IDAT', zlib.deflateSync(rows)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function viewportSheet(leftPngPath, rightPngPath, { gap = 24, padding = 24, bg = [242, 243, 245, 255] } = {}) {
  const left = readPng(leftPngPath, 'leftPngPath');
  const right = readPng(rightPngPath, 'rightPngPath');
  const width = padding * 2 + left.width + gap + right.width;
  const height = padding * 2 + Math.max(left.height, right.height);
  if (width * height > MAX_PIXELS) throw new Error(`Composed sheet ${width}x${height} exceeds the ${MAX_PIXELS} pixel cap.`);

  const canvas = Buffer.alloc(width * height * 4, Buffer.from(bg));
  for (const [img, originX] of [[left, padding], [right, padding + left.width + gap]]) {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        const s = (y * img.width + x) * 4;
        const d = ((padding + y) * width + originX + x) * 4;
        const sa = img.rgba[s + 3];
        if (sa === 255) {
          img.rgba.copy(canvas, d, s, s + 4);
        } else if (sa > 0) {
          const a = sa / 255;
          const under = (canvas[d + 3] / 255) * (1 - a);
          const outA = a + under;
          for (let c = 0; c < 3; c++) canvas[d + c] = Math.round((img.rgba[s + c] * a + canvas[d + c] * under) / outA);
          canvas[d + 3] = Math.round(outA * 255);
        }
      }
    }
  }

  const png = encodeRgba(width, height, canvas);
  return { png, width, height, left, right };
}

export function composeViewportSheet(leftPngPath, rightPngPath, outPath, { gap = 24, padding = 24, bg = [242, 243, 245, 255] } = {}) {
  for (const [name, value] of Object.entries({ leftPngPath, rightPngPath, outPath })) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`${name} must be a non-empty string.`);
  }
  for (const [name, value] of Object.entries({ leftPngPath, rightPngPath })) {
    if (!isFile(value)) throw new Error(`${name} is not an existing regular file: ${value}`);
  }
  for (const [name, value] of Object.entries({ gap, padding })) {
    if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a non-negative integer.`);
  }
  if (!Array.isArray(bg) || bg.length !== 4 || ![...bg].every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) {
    throw new Error('bg must be a [r, g, b, a] array of bytes.');
  }

  const resolved = path.resolve(outPath);
  if (path.extname(resolved).toLowerCase() !== '.png') throw new Error('outPath must end in .png.');
  assertOutsideRepo(resolved, 'Sheet output');
  if (fs.lstatSync(resolved, { throwIfNoEntry: false })) {
    throw new Error('outPath must not overwrite an input render or any existing file.');
  }
  const { png, width, height, left, right } = viewportSheet(leftPngPath, rightPngPath, { gap, padding, bg });
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  assertOutsideRepo(resolved, 'Sheet output');
  fs.writeFileSync(resolved, png, { flag: 'wx' });

  return {
    ok: true,
    outPath: resolved,
    width,
    height,
    sha256: sha256Buffer(png),
    left: { width: left.width, height: left.height },
    right: { width: right.width, height: right.height },
  };
}

function selectedSlot(ids, slot) {
  return ids.some(id => normId(id) === normId(slot?.id));
}

function supportedThemes(job) {
  return job.creation?.darkModeSupported === false ? ['light'] : ['light', 'dark'];
}

export function buildPolishPacket(job, { directorsDir } = {}) {
  if (!isPlainObject(job)) throw new Error('buildPolishPacket: job must be a plain object.');
  const items = Array.isArray(job.director?.tally?.items) ? job.director.tally.items : [];
  const byVerdict = (verdict) => structuredClone(
    items.filter((item) => String(item?.verdict || '').trim().toLowerCase() === verdict),
  );

  const selection = job.finalGate?.selection?.selectedIds;
  const selectedIds = Array.isArray(selection) ? [...selection] : [];
  const recorded = job.creation?.polish?.beforeRenderPaths;
  const slots = Array.isArray(job.finalGate?.directions) ? job.finalGate.directions : [];
  const chosen = slots.filter(slot => slot && selectedSlot(selectedIds, slot));
  const useFirstRead = job.workflowVersion >= 10 && resolveScope(job) === 'heavy';
  const beforeRenderPaths = Array.isArray(recorded) && recorded.length
    ? [...recorded] : chosen.flatMap(slot => Array.isArray(slot.renderPaths) ? slot.renderPaths : []);
  const context = packetContext(job, directorsDir);
  const taskPaths = key => Object.fromEntries(supportedThemes(job)
    .map(theme => [theme, job.creation?.screenshots?.[theme]?.[key]]).filter(([, file]) => file));

  return {
    ...context,
    selectedIds,
    ...(job.workflowVersion >= 8 && chosen.length > 0 && {
      selectedIdeas: chosen.map(({ id, concept, firstRead, decisionPath }) => ({
        id, visualDevice: concept?.visualDevice, experience: concept?.experience,
        ...(job.workflowVersion >= 9 && { composition: concept?.composition }),
        ...(useFirstRead && { firstRead: structuredClone(firstRead) }),
        ...(useFirstRead && job.workflowVersion >= 11 && decisionPath && { decisionPath }),
      })),
      ...(useFirstRead && {
        clarityCheck: job.workflowVersion >= 12
          ? 'Replay the choice at the smallest size. Compare the leading cue and its nearest rival against firstRead.contrast. Check that repeated targets stay easy to find. Remove the main graphic temporarily. If the same relationship is just as clear without it, change the composition. Recheck both sizes.'
          : job.workflowVersion >= 11
          ? 'Compare the smallest view before and after against each selected firstRead. Make the first action or distinction unmistakable where it matters. Preserve the relationship in signature that a plain list would lose. If either fails, rework the composition. Repeat the choice and recheck both sizes.'
          : 'Compare the smallest view before and after against each selected firstRead. Use the existing form and type to show where to act. Put a familiar action word on its target and critical facts beside the choice. Remove a competing step or ambiguous symbol. For reading or static work, make the comparison legible in place. If repeated controls or a second diagram weaken the composition, simplify the cue and recheck both sizes.',
      }),
      ...(String(job.finalGate.selection.mode).trim().toLowerCase() === 'blend' && { blendNotes: job.finalGate.selection.blendNotes }),
    }),
    beforeRenderPaths,
    ...(!(job.workflowVersion >= 7) && job.creation?.screenshots?.light?.['390-task'] && { taskView: job.creation.screenshots.light['390-task'] }),
    ...(job.workflowVersion >= 7 && { taskViews: taskPaths('390-task') }),
    ...(job.workflowVersion >= 8 && context.director.proofLane === 'dom' && {
      desktopTaskViews: taskPaths('1440-task'),
      taskCheck: 'Inspect 390-first and 1440-first in every supported theme. Compare the same decision in fresh 390-task and 1440-task views. Record all in screenshots and inspectedViews. A staticReason can excuse only task views, never a blend.',
    }),
    keepFacts: byVerdict('keep'),
    killBans: byVerdict('kill'),
    checklist: structuredClone(CRAFT_POLISH_CHECKLIST),
    maxPolishPasses: MAX_POLISH_PASSES,
    requiredPolishFields: [
      'passesUsed',
      'inspectedViews',
      'artifactPath',
      'beforeArtifactSha256',
      'afterArtifactSha256',
      'checklist',
      'defectsFound',
      'keepsPreserved',
      'verdict',
    ],
  };
}

const concrete = (text, minLength) => typeof text === 'string'
  && text.trim().length >= minLength && !isBoilerplateTell(text)
  && new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu)).size >= 3
  && !/\b(?:looks? (?:good|great|fine)|no (?:issues|defects|problems) (?:found|seen)|all (?:seven |7 )?checks passed)\b/i.test(text);

function renderDigests(paths) {
  const digests = new Set();
  for (const file of paths) {
    if (typeof file !== 'string' || !path.isAbsolute(file)) continue;
    try {
      digests.add(inspectProofPng(file).digest);
    } catch {
      // Render lists also contain HTML, directories and presentation sheets.
    }
  }
  return digests;
}

// directorsDir is accepted for signature parity with the other stage checks; no card is read here.
export function checkPolish(job, { directorsDir } = {}) {
  const failures = [];
  const warnings = [];
  const views = new Map(); // real path -> decoded proof
  const done = () => ({
    ok: failures.length === 0,
    stage: 'polish',
    summary: {
      passesUsed: Number.isInteger(job?.creation?.polish?.passesUsed) ? job.creation.polish.passesUsed : 0,
      defectsFixed: Array.isArray(job?.creation?.polish?.defectsFound) ? job.creation.polish.defectsFound.length : 0,
      inspectedCount: views.size,
    },
    failures,
    warnings,
  });

  if (!isPlainObject(job)) {
    failures.push('job must be a plain object.');
    return done();
  }
  const p = job.creation?.polish;
  if (!isPlainObject(p)) {
    failures.push('creation.polish is missing: run the polish pass and record it.');
    return done();
  }

  const directorId = String(job.director?.id || '').trim().toLowerCase();
  const cardLane = Object.hasOwn(DIRECTORS, directorId) ? DIRECTORS[directorId].proofLane : undefined;
  const proofLane = cardLane || routeJob(job).route.proofLane;
  if (directorId && !cardLane) failures.push(`Unknown director "${directorId}".`);
  if (job.director?.proofLane !== undefined && job.director.proofLane !== proofLane) {
    failures.push(`director.proofLane must match the director lane "${proofLane}".`);
  }

  if (p.required !== undefined && typeof p.required !== 'boolean') {
    failures.push('creation.polish.required must be a boolean.');
  }
  if (!Number.isInteger(p.passesUsed) || p.passesUsed < 1 || p.passesUsed > MAX_POLISH_PASSES) {
    failures.push(`creation.polish.passesUsed must be an integer from 1 to ${MAX_POLISH_PASSES}.`);
  }
  if (p.verdict !== 'pass') failures.push('creation.polish.verdict must be "pass".');
  if (p.keepsPreserved !== true) failures.push('creation.polish.keepsPreserved must be true.');

  if (!Array.isArray(p.inspectedViews)) {
    failures.push('creation.polish.inspectedViews must be an array of absolute PNG paths.');
  } else {
    for (const [i, view] of p.inspectedViews.entries()) {
      const at = `creation.polish.inspectedViews[${i}]`;
      if (typeof view !== 'string' || !path.isAbsolute(view)) {
        failures.push(`${at} must be an absolute PNG path.`);
        continue;
      }
      try {
        const real = fs.realpathSync.native(view);
        views.set(real, inspectProofPng(real));
      } catch (err) {
        failures.push(`${at} cannot be inspected: ${err.message}`);
      }
    }
  }

  const renders = [...views.values()];
  const selected = job.finalGate?.selection?.selectedIds;
  const directions = job.finalGate?.directions;
  const selectedPaths = [];
  if (Array.isArray(selected) && selected.length && Array.isArray(directions)) {
    const otherPaths = [];
    for (const slot of directions) {
      if (!Array.isArray(slot?.renderPaths)) continue;
      const paths = selectedSlot(selected, slot) ? selectedPaths : otherPaths;
      paths.push(...slot.renderPaths);
    }
    const unselected = renderDigests(otherPaths);
    if (renders.some(view => unselected.has(view.digest))) {
      failures.push('creation.polish.inspectedViews includes a render from an unselected direction.');
    }
  }
  const beforePaths = Array.isArray(p.beforeRenderPaths) ? p.beforeRenderPaths : [];
  let previous;
  if (p.defectsFound?.length && renders.length) {
    previous = renderDigests([...beforePaths, ...selectedPaths]);
    if (renders.every(view => previous.has(view.digest))) {
      failures.push('Recorded fixes require at least one changed view since beforeRenderPaths.');
    }
  }
  if (proofLane === 'dom') {
    if (job.workflowVersion >= 6) {
      const blend = String(job.finalGate?.selection?.mode).trim().toLowerCase() === 'blend';
      const unchanged = !blend && typeof p.staticReason === 'string' && p.staticReason.trim().length >= 20 && !isBoilerplateTell(p.staticReason);
      const themes = supportedThemes(job);
      const paired = job.workflowVersion >= 8;
      const widths = paired ? [390, 1440] : [390];
      const inspected = file => typeof file === 'string' && isFile(file) ? views.get(fs.realpathSync.native(file)) : null;
      const tasks = themes.flatMap(theme => widths.map(width => {
        const key = width + '-task';
        const file = job.creation.screenshots?.[theme]?.[key];
        return { theme, width, key, file, detail: inspected(file) };
      }));
      const staticOnly = unchanged && (!paired || tasks.every(task => task.file === undefined));
      const ordinary = themes.flatMap(theme => Object.entries(job.creation.screenshots?.[theme] || {})
        .filter(([name]) => !tasks.some(task => task.key === name)).map(([, file]) => file));
      const seen = renderDigests(ordinary);
      const prior = paired ? previous ?? renderDigests([...beforePaths, ...selectedPaths]) : renderDigests(beforePaths);
      const openings = new Set();
      for (const { theme, width, key, file, detail } of tasks) {
        if (paired) {
          const opening = inspected(job.creation.screenshots?.[theme]?.[width + '-first']);
          if (opening?.width !== width || opening.height < 240 || openings.has(opening.digest)) {
            failures.push('Inspect a distinct opening view from creation.screenshots.' + theme + '["' + width + '-first"] in polish.inspectedViews.');
          } else openings.add(opening.digest);
        }
        if (staticOnly && file === undefined) continue;
        if (!detail || detail.width !== width || detail.height < 240 ||
            (!paired && !renders.some(view => view.digest !== detail.digest && view.width >= 300 && view.width <= 500)) ||
            seen.has(detail.digest) || prior.has(detail.digest)) {
          failures.push('Include a distinct ' + width + 'px task view in creation.screenshots.' + theme + '["' + key + '"] and polish.inspectedViews.' +
            (blend ? '' : ' If no alternate state exists, explain why in polish.staticReason.'));
        } else {
          seen.add(detail.digest);
        }
      }
    }
    if (!renders.some(({ width, height }) => width >= 300 && width <= 500 && height >= 240)) {
      failures.push(`${proofLane} proof needs a mobile PNG (300-500px wide, at least 240px tall).`);
    }
    if (!renders.some(({ width, height }) => width >= 1000 && height >= 240)) {
      failures.push('dom proof needs a desktop PNG (at least 1000x240).');
    }
  } else if (proofLane === 'native') {
    for (const width of [320, 390]) {
      if (!renders.some(v => v.width === width && v.height >= 240)) {
        failures.push(`native proof needs a ${width}px phone PNG at least 240px tall.`);
      }
    }
  } else if (proofLane === 'raster') {
    const widths = renders.filter(v => v.height >= 160).map(v => v.width);
    if (!widths.some(w => w >= 240 && w <= 500) || !widths.some(w => w > 500)) {
      failures.push('raster proof needs distinct scales (240-500px thumbnail and >500px full-res, both at least 160px tall).');
    }
  }

  const before = p.beforeArtifactSha256;
  const after = p.afterArtifactSha256;
  for (const [name, value] of [['beforeArtifactSha256', before], ['afterArtifactSha256', after]]) {
    if (typeof value !== 'string' || !HEX64.test(value)) failures.push(`creation.polish.${name} must be a lowercase SHA-256 hex digest.`);
  }
  const artifact = p.artifactPath;
  const targets = job.creation.targetFiles;
  if (typeof artifact !== 'string' || !path.isAbsolute(artifact) || !isFile(artifact)) {
    failures.push('creation.polish.artifactPath must be an absolute path to an existing file.');
  } else {
    try {
      const real = fs.realpathSync.native(artifact);
      const entry = typeof targets === 'string' && path.isAbsolute(targets) && fs.statSync(targets).isDirectory()
        ? path.join(targets, 'index.html') : targets;
      if (!(Array.isArray(entry) ? entry : [entry]).some(target =>
        typeof target === 'string' && path.isAbsolute(target) && isFile(target) && fs.realpathSync.native(target) === real)) {
        failures.push('creation.polish.artifactPath must match a file in creation.targetFiles.');
      }
      if (sha256Buffer(fs.readFileSync(real)) !== after) {
        failures.push('creation.polish.afterArtifactSha256 does not match the live artifactPath file.');
      }
    } catch (err) {
      failures.push(`creation.polish.artifactPath cannot be checked: ${err.message}`);
    }
  }

  if (!isPlainObject(p.checklist)) {
    failures.push('creation.polish.checklist must be an object keyed by checklist id.');
  } else {
    for (const { id } of CRAFT_POLISH_CHECKLIST) {
      if (p.checklist[id] !== true) failures.push(`creation.polish.checklist.${id} must be true.`);
    }
  }

  if (!Array.isArray(p.defectsFound)) {
    failures.push('creation.polish.defectsFound must be an array.');
  } else if (p.defectsFound.length) {
    const ids = CRAFT_POLISH_CHECKLIST.map((c) => c.id);
    for (const [i, defect] of p.defectsFound.entries()) {
      const at = `creation.polish.defectsFound[${i}]`;
      if (!isPlainObject(defect)) {
        failures.push(`${at} must be an object.`);
        continue;
      }
      if (!ids.includes(defect.checkId)) failures.push(`${at}.checkId must be a checklist id.`);
      if (typeof defect.viewport !== 'string' || !defect.viewport.trim()) failures.push(`${at}.viewport is required.`);
      if (!concrete(defect.observation, 10)) failures.push(`${at}.observation must be a concrete observation (>= 10 chars).`);
      if (!concrete(defect.fixApplied, 10)) failures.push(`${at}.fixApplied must describe the concrete fix (>= 10 chars).`);
      if (defect.verified !== true) failures.push(`${at}.verified must be true.`);
    }
    if (before === after) failures.push('Defects were recorded but afterArtifactSha256 equals beforeArtifactSha256: the artifact was not modified.');
  } else if (!concrete(p.cleanEvidence, 24)) {
    failures.push('creation.polish.cleanEvidence must name concrete rendered observations (>= 24 chars) when no defects are recorded.');
  }

  return done();
}
