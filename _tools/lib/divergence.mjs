/**
 * Pure-Node 32x32 structural wireframe divergence gate.
 * Decodes PNG screenshots without external dependencies and measures
 * color/theme/shift/crop-invariant structural overlap to catch paint-swap clones.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
import { isBoilerplateTell } from './director.mjs';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GRID_SIZE = 32;
const MIN_SKEL_WIDTH = 32;
const MIN_SKEL_HEIGHT = 16;
const MIN_GRID_STD = 2.0;
const MIN_CROP_STD = 5.0;

export const INTERACTIVE_ARCHETYPES = ['atmosphere-story', 'direct-utility', 'asymmetric-proof'];
export const STATIC_ARCHETYPES = ['full-bleed-hero', 'typographic-architecture', 'modular-editorial-grid'];

const GENERIC_ARCHETYPE_WORDS = '(?:default|standard|basic|generic|normal|plain|simple|clean|modern|minimal|option|direction|layout|design|concept|version|variant|draft|comp|style|theme|mode|dark|light|color|colour|palette|recolor|recolour|swap|skin|v\\d*|no|num|one|two|three|four|five|first|second|third|[a-d]\\d*|\\d+)';
const GENERIC_ARCHETYPE_RE = new RegExp(`^${GENERIC_ARCHETYPE_WORDS}(?:\\s+${GENERIC_ARCHETYPE_WORDS})*$`, 'i');
const BOILERPLATE_RISK_RE = /^(?:no|none|n\/a|na|zero|not|nothing|whatsoever|significant|notable|meaningful|serious|concern|concerns|applicable|caveat|caveats|limitation|limitations|weakness|weaknesses|unknown|tbd|todo|nil|currently|yet|so|far|seen|observed|identified|detected|foreseen|apparent|worth|noting|mentioning|for|one|option|direction|design|minimal|minor|small|low|real|major|known|obvious|clear|actual|any|big|biggest|risk|risks|downside|downsides|issue|issues|flaw|flaws|problem|problems|tradeoff|tradeoffs|trade|off|offs|at|all|here|found|expected|really|very|looks?|good|great|fine|solid|clean|safe|easy|to|be|is|are|there|that|it|this|\s)+$/i;

function normKey(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function isGenericArchetype(archetype) {
  const letters = (archetype.match(/\p{L}/gu) || []).length;
  if (archetype.length < 4 || letters < 3) return true;
  return GENERIC_ARCHETYPE_RE.test(normKey(archetype));
}

function isBoilerplateRisk(text) {
  if (isBoilerplateTell(text)) return true;
  const cleaned = String(text || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s/]+/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned || !/\p{L}/u.test(cleaned)) return true;
  return BOILERPLATE_RISK_RE.test(cleaned);
}

/**
 * Return true only when at least one direction slot holds meaningful authored fields.
 */
export function hasPopulatedDirections(dirs) {
  if (!Array.isArray(dirs) || dirs.length === 0) return false;
  return dirs.some((d) => {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
    const status = String(d.status || '').trim().toLowerCase();
    return (
      (typeof d.skeletonPath === 'string' && d.skeletonPath.trim().length > 0) ||
      (typeof d.archetype === 'string' && d.archetype.trim().length > 0) ||
      (typeof d.thesis === 'string' && d.thesis.trim().length > 0) ||
      status === 'pass' ||
      status === 'drop'
    );
  });
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function channelsForColorType(colorType) {
  switch (colorType) {
    case 0: return 1; // Grayscale
    case 2: return 3; // RGB
    case 3: return 1; // Indexed (PLTE)
    case 4: return 2; // Grayscale + Alpha
    case 6: return 4; // RGBA
    default: return 0;
  }
}

/**
 * Decode an 8-bit or 16-bit non-interlaced PNG buffer into a grayscale luminance array.
 */
export function decodePng(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature.');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let compression = -1;
  let filter = -1;
  let interlace = -1;
  let sawIhdr = false;
  let sawIend = false;
  let palette = null;
  let trns = null;
  const idatChunks = [];

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const crcEnd = dataEnd + 4;
    if (crcEnd > buf.length) {
      throw new Error(`Truncated PNG chunk "${type}".`);
    }
    const data = buf.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      if (length !== 13 || sawIhdr) throw new Error('Invalid PNG IHDR chunk.');
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      compression = data[10];
      filter = data[11];
      interlace = data[12];
      sawIhdr = true;
    } else if (type === 'PLTE') {
      if (length === 0 || length % 3 !== 0) throw new Error('Invalid PNG PLTE chunk.');
      palette = Buffer.from(data);
    } else if (type === 'tRNS') {
      trns = Buffer.from(data);
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }
    offset = crcEnd;
  }

  if (!sawIhdr) throw new Error('PNG missing IHDR chunk.');
  if (!sawIend) throw new Error('PNG missing IEND chunk.');
  if (width <= 0 || height <= 0) throw new Error(`Invalid PNG dimensions (${width}x${height}).`);
  if (compression !== 0) throw new Error(`Unsupported PNG compression method: ${compression}.`);
  if (filter !== 0) throw new Error(`Unsupported PNG filter method: ${filter}.`);
  if (interlace !== 0) throw new Error('Interlaced PNGs are not supported by the pure-Node decoder.');
  if (![8, 16].includes(bitDepth)) throw new Error(`Unsupported PNG bit depth: ${bitDepth} (expected 8 or 16).`);
  if (![0, 2, 3, 4, 6].includes(colorType)) throw new Error(`Unsupported PNG color type: ${colorType}.`);
  if (colorType === 3) {
    if (bitDepth !== 8) throw new Error(`Unsupported indexed PNG bit depth: ${bitDepth} (expected 8).`);
    if (!palette) throw new Error('Indexed PNG missing PLTE chunk.');
  }
  if (!idatChunks.length) throw new Error('PNG missing IDAT image data.');

  const channels = channelsForColorType(colorType);
  const bytesPerSample = bitDepth / 8;
  const bpp = channels * bytesPerSample;
  const stride = width * bpp;
  const expectedLength = height * (1 + stride);
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  if (inflated.length !== expectedLength) {
    throw new Error(`PNG inflated data length mismatch (expected ${expectedLength}, got ${inflated.length}).`);
  }

  const raw = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const srcRow = y * (1 + stride);
    const filterType = inflated[srcRow];
    const dstRow = y * stride;
    const prevRow = dstRow - stride;
    for (let x = 0; x < stride; x++) {
      const byte = inflated[srcRow + 1 + x];
      const left = x >= bpp ? raw[dstRow + x - bpp] : 0;
      const up = y > 0 ? raw[prevRow + x] : 0;
      const upLeft = y > 0 && x >= bpp ? raw[prevRow + x - bpp] : 0;
      let val;
      switch (filterType) {
        case 0: val = byte; break;
        case 1: val = (byte + left) & 0xff; break;
        case 2: val = (byte + up) & 0xff; break;
        case 3: val = (byte + ((left + up) >> 1)) & 0xff; break;
        case 4: val = (byte + paethPredictor(left, up, upLeft)) & 0xff; break;
        default: throw new Error(`Invalid PNG scanline filter type: ${filterType}.`);
      }
      raw[dstRow + x] = val;
    }
  }

  const luminance = new Float64Array(width * height);
  const compositeOverWhite = (channel, alphaByte) => {
    const a = alphaByte / 255;
    return channel * a + 255 * (1 - a);
  };

  for (let i = 0; i < width * height; i++) {
    const p = i * bpp;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 255;
    if (colorType === 0) {
      r = g = b = raw[p];
    } else if (colorType === 2) {
      r = raw[p];
      g = raw[p + bytesPerSample];
      b = raw[p + 2 * bytesPerSample];
    } else if (colorType === 3) {
      const idx = raw[p];
      const palOffset = idx * 3;
      if (palOffset + 2 >= palette.length) {
        throw new Error(`PNG palette index ${idx} out of range.`);
      }
      r = palette[palOffset];
      g = palette[palOffset + 1];
      b = palette[palOffset + 2];
      if (trns && idx < trns.length) a = trns[idx];
    } else if (colorType === 4) {
      r = g = b = raw[p];
      a = raw[p + bytesPerSample];
    } else if (colorType === 6) {
      r = raw[p];
      g = raw[p + bytesPerSample];
      b = raw[p + 2 * bytesPerSample];
      a = raw[p + 3 * bytesPerSample];
    }
    if (a < 255) {
      r = compositeOverWhite(r, a);
      g = compositeOverWhite(g, a);
      b = compositeOverWhite(b, a);
    }
    luminance[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  return { width, height, colorType, bitDepth, luminance };
}

function gridStd(grid) {
  let mean = 0;
  for (let i = 0; i < grid.length; i++) mean += grid[i];
  mean /= grid.length;
  let variance = 0;
  for (let i = 0; i < grid.length; i++) {
    const d = grid[i] - mean;
    variance += d * d;
  }
  return Math.sqrt(variance / grid.length);
}

function downsampleRect(luminance, srcWidth, rx, ry, rw, rh) {
  const grid = new Float64Array(GRID_SIZE * GRID_SIZE);
  for (let gy = 0; gy < GRID_SIZE; gy++) {
    const y0 = ry + Math.min(rh - 1, Math.floor((gy * rh) / GRID_SIZE));
    const y1 = ry + Math.min(rh, Math.max(Math.floor((gy * rh) / GRID_SIZE) + 1, Math.floor(((gy + 1) * rh) / GRID_SIZE)));
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const x0 = rx + Math.min(rw - 1, Math.floor((gx * rw) / GRID_SIZE));
      const x1 = rx + Math.min(rw, Math.max(Math.floor((gx * rw) / GRID_SIZE) + 1, Math.floor(((gx + 1) * rw) / GRID_SIZE)));
      let sum = 0;
      let count = 0;
      for (let y = y0; y < y1; y++) {
        const row = y * srcWidth;
        for (let x = x0; x < x1; x++) {
          sum += luminance[row + x];
          count++;
        }
      }
      grid[gy * GRID_SIZE + gx] = count ? sum / count : 0;
    }
  }
  return grid;
}

/**
 * Area-average decoded PNG luminance down to a 32x32 structural grid.
 */
export function downsample32x32(decoded) {
  return downsampleRect(decoded.luminance, decoded.width, 0, 0, decoded.width, decoded.height);
}

function extractContentCrop32x32(decoded) {
  const { width, height, luminance } = decoded;
  const border = [];
  for (let x = 0; x < width; x++) {
    border.push(luminance[x], luminance[(height - 1) * width + x]);
  }
  for (let y = 1; y < height - 1; y++) {
    border.push(luminance[y * width], luminance[y * width + width - 1]);
  }
  border.sort((a, b) => a - b);
  const bgLum = border[Math.floor(border.length / 2)] ?? 255;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (Math.abs(luminance[row + x] - bgLum) >= 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  if (maxX < minX || cw < 4 || ch < 4) return null;
  if (cw === width && ch === height) return null;
  const grid = downsampleRect(luminance, width, minX, minY, cw, ch);
  const std = gridStd(grid);
  return std >= MIN_CROP_STD ? grid : null;
}

function overlapAtShift(gridA, gridB, dx, dy) {
  const xStart = Math.max(0, -dx);
  const xEnd = Math.min(GRID_SIZE, GRID_SIZE - dx);
  const yStart = Math.max(0, -dy);
  const yEnd = Math.min(GRID_SIZE, GRID_SIZE - dy);
  const n = (xEnd - xStart) * (yEnd - yStart);
  if (n <= 0) return { overlap: 0, absLumR: 0, edgeSim: 0 };

  let meanA = 0;
  let meanB = 0;
  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      meanA += gridA[y * GRID_SIZE + x];
      meanB += gridB[(y + dy) * GRID_SIZE + (x + dx)];
    }
  }
  meanA /= n;
  meanB /= n;

  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let y = yStart; y < yEnd; y++) {
    for (let x = xStart; x < xEnd; x++) {
      const da = gridA[y * GRID_SIZE + x] - meanA;
      const db = gridB[(y + dy) * GRID_SIZE + (x + dx)] - meanB;
      cov += da * db;
      varA += da * da;
      varB += db * db;
    }
  }
  const stdA = Math.sqrt(varA / n);
  const stdB = Math.sqrt(varB / n);
  if (stdA < 1 && stdB < 1) {
    return { overlap: 1, absLumR: 1, edgeSim: 1 };
  }
  const absLumR = (stdA >= 1 && stdB >= 1)
    ? Math.min(1, Math.abs(cov / Math.sqrt(varA * varB)))
    : 0;

  let edgeDot = 0;
  let edgeNormA = 0;
  let edgeNormB = 0;
  for (let y = yStart; y < yEnd - 1; y++) {
    for (let x = xStart; x < xEnd - 1; x++) {
      const ia = y * GRID_SIZE + x;
      const ib = (y + dy) * GRID_SIZE + (x + dx);
      const gA = Math.abs(gridA[ia + 1] - gridA[ia]) + Math.abs(gridA[ia + GRID_SIZE] - gridA[ia]);
      const gB = Math.abs(gridB[ib + 1] - gridB[ib]) + Math.abs(gridB[ib + GRID_SIZE] - gridB[ib]);
      edgeDot += gA * gB;
      edgeNormA += gA * gA;
      edgeNormB += gB * gB;
    }
  }
  const edgeSim = (edgeNormA > 0 && edgeNormB > 0)
    ? Math.min(1, edgeDot / Math.sqrt(edgeNormA * edgeNormB))
    : 0;

  return { overlap: Math.max(absLumR, edgeSim), absLumR, edgeSim };
}

/**
 * Measure color/theme/1-cell-shift-invariant structural overlap between two 32x32 grids.
 */
export function wireframeOverlap(gridA, gridB) {
  const n = GRID_SIZE * GRID_SIZE;
  if (!gridA || !gridB || gridA.length !== n || gridB.length !== n) {
    throw new Error(`wireframeOverlap expects two ${n}-element Float64Arrays.`);
  }
  let best = { overlap: -1, absLumR: 0, edgeSim: 0 };
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const s = overlapAtShift(gridA, gridB, dx, dy);
      if (s.overlap > best.overlap) best = s;
    }
  }
  return {
    overlap: Number(best.overlap.toFixed(4)),
    absLumR: Number(best.absLumR.toFixed(4)),
    edgeSim: Number(best.edgeSim.toFixed(4)),
  };
}

/**
 * Compare pairwise structural wireframe overlap across 2+ skeleton PNG files.
 */
export function compareSkeletons(items, { maxOverlap = 0.70 } = {}) {
  const failures = [];
  const pairs = [];
  if (typeof maxOverlap !== 'number' || !Number.isFinite(maxOverlap) || maxOverlap <= 0 || maxOverlap > 1) {
    return {
      ok: false,
      maxOverlap,
      pairs,
      failures: [`Invalid maxOverlap (${maxOverlap}): expected a finite number in (0, 1].`],
    };
  }
  if (!Array.isArray(items) || items.length < 2) {
    return {
      ok: false,
      maxOverlap,
      pairs,
      failures: ['compareSkeletons requires at least 2 PNG paths to compare.'],
    };
  }

  const decodedItems = [];
  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    const id = typeof raw === 'string' ? path.basename(raw) : String(raw?.id || raw?.name || `#${i + 1}`);
    const filePath = typeof raw === 'string' ? raw : raw?.skeletonPath;
    if (typeof filePath !== 'string' || !filePath.trim()) {
      failures.push(`Skeleton "${id}" is missing a PNG path.`);
      continue;
    }
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      failures.push(`Skeleton PNG not found for "${id}": ${filePath}`);
      continue;
    }
    try {
      const bytes = fs.readFileSync(resolved);
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      const dec = decodePng(bytes);
      if (dec.width < MIN_SKEL_WIDTH || dec.height < MIN_SKEL_HEIGHT) {
        failures.push(`Skeleton "${id}" is too small (${dec.width}x${dec.height}px; minimum ${MIN_SKEL_WIDTH}x${MIN_SKEL_HEIGHT}px).`);
        continue;
      }
      const grid = downsample32x32(dec);
      if (gridStd(grid) < MIN_GRID_STD) {
        failures.push(`Skeleton "${id}" has insufficient visual structure (blank or uniform image).`);
        continue;
      }
      const crop = extractContentCrop32x32(dec);
      decodedItems.push({ id, filePath: resolved, sha256, grid, crop });
    } catch (err) {
      failures.push(`Failed to decode PNG for "${id}" (${filePath}): ${err.message}`);
    }
  }

  for (let i = 0; i < decodedItems.length; i++) {
    for (let j = i + 1; j < decodedItems.length; j++) {
      const left = decodedItems[i];
      const right = decodedItems[j];
      const identicalBytes = left.sha256 === right.sha256;
      let scores;
      if (identicalBytes) {
        scores = { overlap: 1, absLumR: 1, edgeSim: 1 };
      } else {
        scores = wireframeOverlap(left.grid, right.grid);
        if (left.crop && right.crop) {
          const cropScores = wireframeOverlap(left.crop, right.crop);
          if (cropScores.overlap > scores.overlap) {
            scores = cropScores;
          }
        }
      }
      const pass = !identicalBytes && scores.overlap <= maxOverlap;
      pairs.push({
        a: left.id,
        b: right.id,
        overlap: scores.overlap,
        absLumR: scores.absLumR,
        edgeSim: scores.edgeSim,
        identicalBytes,
        pass,
      });
      if (identicalBytes) {
        failures.push(`Duplicate skeleton PNG bytes between "${left.id}" and "${right.id}".`);
      } else if (scores.overlap > maxOverlap) {
        const pct = (scores.overlap * 100).toFixed(1);
        const maxPct = (maxOverlap * 100).toFixed(1);
        failures.push(
          `Wireframe overlap ${pct}% between "${left.id}" and "${right.id}" exceeds ${maxPct}% limit ` +
          `(absLumR=${scores.absLumR}, edgeSim=${scores.edgeSim}) — redraw from a distinct layout structure.`
        );
      }
    }
  }

  return {
    ok: failures.length === 0,
    maxOverlap,
    pairs,
    failures,
  };
}

/**
 * Job-level divergence gate validating archetypes, 15s Pick-or-Blend cards,
 * Stage 4 KEEP retention, and pairwise 32x32 wireframe overlap.
 */
export function checkDivergence(job, { maxOverlap = 0.70, directionsOverride } = {}) {
  const failures = [];
  const warnings = [];
  const pairs = [];

  if (typeof maxOverlap !== 'number' || !Number.isFinite(maxOverlap) || maxOverlap <= 0 || maxOverlap > 1) {
    return {
      ok: false,
      stage: 'divergence',
      checkedCount: 0,
      maxOverlap,
      pairs,
      failures: [`Invalid maxOverlap (${maxOverlap}): expected a finite number in (0, 1].`],
      warnings,
    };
  }

  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    return {
      ok: false,
      stage: 'divergence',
      checkedCount: 0,
      maxOverlap,
      pairs,
      failures: ['Job must be a valid JSON object.'],
      warnings,
    };
  }

  let directions;
  if (Array.isArray(directionsOverride)) {
    directions = directionsOverride;
  } else if (hasPopulatedDirections(job.finalGate?.directions)) {
    directions = job.finalGate.directions.filter((d) => String(d?.status || '').trim().toLowerCase() !== 'drop');
  } else if (Array.isArray(job.creation?.roughs)) {
    directions = job.creation.roughs;
  } else {
    directions = [];
  }

  if (directions.length < 1 || directions.length > 3) {
    failures.push(`check-divergence requires 1 to 3 surviving directions (got ${directions.length}).`);
    return {
      ok: false,
      stage: 'divergence',
      checkedCount: directions.length,
      maxOverlap,
      pairs,
      failures,
      warnings,
    };
  }

  const keepItems = Array.isArray(job.director?.tally?.items)
    ? job.director.tally.items.filter((item) => item && typeof item === 'object' && String(item.verdict || '').toLowerCase() === 'keep')
    : [];

  const seenArchetypes = new Set();
  const seenTheses = new Set();
  const seenBestFor = new Set();
  const validSkeletons = [];

  for (let i = 0; i < directions.length; i++) {
    const dir = directions[i];
    if (!dir || typeof dir !== 'object' || Array.isArray(dir)) {
      failures.push(`Direction[${i}] must be an object.`);
      continue;
    }
    const label = String(dir.id || dir.name || `#${i + 1}`);

    const archetype = typeof dir.archetype === 'string' ? dir.archetype.trim() : '';
    const archetypeNorm = normKey(archetype);
    if (isGenericArchetype(archetype)) {
      failures.push(`Direction "${label}" requires a specific non-generic archetype (>=4 chars, >=3 letters).`);
    } else if (seenArchetypes.has(archetypeNorm)) {
      failures.push(`Duplicate archetype "${archetype}" on direction "${label}" — each surviving direction must use a distinct archetype.`);
    } else {
      seenArchetypes.add(archetypeNorm);
    }

    const thesis = typeof dir.thesis === 'string' ? dir.thesis.trim() : '';
    const thesisNorm = normKey(thesis);
    if (thesis.length < 12 || isBoilerplateTell(thesis)) {
      failures.push(`Direction "${label}" requires a concrete 1-line thesis (>=12 chars, no boilerplate).`);
    } else if (seenTheses.has(thesisNorm)) {
      failures.push(`Duplicate thesis on direction "${label}" — each direction needs a distinct thesis.`);
    } else {
      seenTheses.add(thesisNorm);
    }

    const bestFor = typeof dir.bestFor === 'string' ? dir.bestFor.trim() : '';
    const bestForNorm = normKey(bestFor);
    if (bestFor.length < 10 || isBoilerplateTell(bestFor)) {
      failures.push(`Direction "${label}" requires a concrete bestFor field (>=10 chars, no boilerplate).`);
    } else if (seenBestFor.has(bestForNorm)) {
      failures.push(`Duplicate bestFor on direction "${label}" — differentiate who each option fits best.`);
    } else {
      seenBestFor.add(bestForNorm);
    }

    const biggestRisk = typeof dir.biggestRisk === 'string' ? dir.biggestRisk.trim() : '';
    if (biggestRisk.length < 10 || isBoilerplateRisk(biggestRisk)) {
      failures.push(`Direction "${label}" requires an honest biggestRisk trade-off (>=10 chars, no boilerplate like "none" or "no risk").`);
    }

    if (keepItems.length > 0) {
      const retained = Array.isArray(dir.retainedKeeps)
        ? dir.retainedKeeps.filter((k) => typeof k === 'string' && k.trim().length > 0).map(normKey).filter(Boolean)
        : [];
      for (const keep of keepItems) {
        const keepId = typeof keep.id === 'string' && keep.id.trim() ? normKey(keep.id) : '';
        const keepLocus = typeof keep.locus === 'string' && keep.locus.trim() ? normKey(keep.locus) : '';
        const matched = retained.some((entry) =>
          (keepId && entry === keepId) || (keepLocus && entry === keepLocus)
        );
        if (!matched) {
          failures.push(`Direction "${label}" must retain Stage 4 KEEP item "${keep.id || keep.locus}" in retainedKeeps.`);
        }
      }
    }

    const skelPath = typeof dir.skeletonPath === 'string' ? dir.skeletonPath.trim() : '';
    if (!skelPath || !path.isAbsolute(skelPath)) {
      failures.push(`Direction "${label}" requires an absolute PNG skeletonPath.`);
    } else if (!fs.existsSync(skelPath) || !fs.statSync(skelPath).isFile()) {
      failures.push(`Direction "${label}" skeletonPath does not exist: ${skelPath}`);
    } else {
      try {
        const dec = decodePng(fs.readFileSync(skelPath));
        if (dec.width < MIN_SKEL_WIDTH || dec.height < MIN_SKEL_HEIGHT) {
          failures.push(`Direction "${label}" skeletonPath is too small (${dec.width}x${dec.height}px; minimum ${MIN_SKEL_WIDTH}x${MIN_SKEL_HEIGHT}px).`);
        } else if (gridStd(downsample32x32(dec)) < MIN_GRID_STD) {
          failures.push(`Direction "${label}" skeletonPath has insufficient visual structure (blank or uniform image).`);
        } else {
          validSkeletons.push({ id: label, skeletonPath: skelPath });
        }
      } catch (err) {
        failures.push(`Direction "${label}" skeletonPath is not a readable PNG: ${err.message}`);
      }
    }
  }

  if (validSkeletons.length >= 2) {
    const cmp = compareSkeletons(validSkeletons, { maxOverlap });
    pairs.push(...cmp.pairs);
    failures.push(...cmp.failures);
  } else if (directions.length === 1) {
    warnings.push('Only 1 surviving direction — pairwise wireframe overlap check skipped.');
  }

  return {
    ok: failures.length === 0,
    stage: 'divergence',
    checkedCount: directions.length,
    maxOverlap,
    pairs,
    failures,
    warnings,
  };
}
