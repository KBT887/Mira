/**
 * Medium-aware verifier for print, poster, campaign, and flat raster outputs.
 * - HTML / SVG targets: rendered in Playwright Chromium at exact canvas dimensions (fails closed without browser),
 *   using rendered pixel-diff visibility and contrast probes.
 * - Flat raster targets (PNG/JPEG/WebP): pure-Node integrity and dimension check ONLY (no OCR claims).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser as defaultLaunchBrowser } from './browser.mjs';
import { inspectPage } from './render.mjs';
import { lintCopy } from './copy-tells.mjs';
import { decodePng } from './divergence.mjs';
import { collectSourceFiles } from './verify.mjs';

const RASTER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SOF_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function computePrintReceiptSha256(result) {
  const { receiptSha256, ...canonical } = result;
  return sha256Buffer(Buffer.from(JSON.stringify(canonical), 'utf8'));
}

function adam7InflatedLength(width, height, colorType, bitDepth) {
  const chMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = chMap[colorType];
  if (!channels || ![8, 16].includes(bitDepth)) return null;
  const bpp = channels * (bitDepth / 8);
  const passes = [
    [0, 0, 8, 8],
    [4, 0, 8, 8],
    [0, 4, 4, 8],
    [2, 0, 4, 4],
    [0, 2, 2, 4],
    [1, 0, 2, 2],
    [0, 1, 1, 2],
  ];
  let total = 0;
  for (const [xStart, yStart, xStep, yStep] of passes) {
    if (width <= xStart || height <= yStart) continue;
    const pw = Math.floor((width - xStart + xStep - 1) / xStep);
    const ph = Math.floor((height - yStart + yStep - 1) / yStep);
    total += ph * (1 + pw * bpp);
  }
  return total;
}

function parsePngDimensions(buf) {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature.');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  let sawIhdr = false;
  let sawIend = false;
  const idatChunks = [];
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const crcEnd = dataEnd + 4;
    if (crcEnd > buf.length) throw new Error(`Truncated PNG chunk "${type}".`);
    const expectedCrc = buf.readUInt32BE(dataEnd);
    const actualCrc = crc32(buf.subarray(offset + 4, dataEnd));
    if (actualCrc !== expectedCrc) {
      throw new Error(`PNG CRC mismatch in chunk "${type}".`);
    }
    const data = buf.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      if (length !== 13 || sawIhdr) throw new Error('Invalid PNG IHDR chunk.');
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
      sawIhdr = true;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }
    offset = crcEnd;
  }
  if (!sawIhdr || !idatChunks.length || !sawIend || width <= 0 || height <= 0) {
    throw new Error('Incomplete or corrupted PNG file.');
  }
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  if (!inflated.length) {
    throw new Error('PNG IDAT stream decompressed to zero bytes.');
  }
  if (interlace === 0 && (bitDepth === 8 || bitDepth === 16)) {
    decodePng(buf);
  } else if (interlace === 1) {
    const expectedLen = adam7InflatedLength(width, height, colorType, bitDepth);
    if (expectedLen !== null && inflated.length !== expectedLen) {
      throw new Error(`Interlaced PNG inflated data length mismatch (expected ${expectedLen}, got ${inflated.length}).`);
    }
  }
  return { format: 'png', width, height };
}

function parseJpegDimensions(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    throw new Error('Invalid JPEG signature.');
  }
  let offset = 2;
  let width = 0;
  let height = 0;
  let sawSof = false;
  const dqtIds = new Set();
  const sofTableIds = new Set();
  let sawSos = false;
  let hasEntropyData = false;
  let sawEoi = false;

  while (offset < buf.length) {
    if (buf[offset] !== 0xff) {
      throw new Error('Invalid JPEG marker stream.');
    }
    while (offset < buf.length && buf[offset] === 0xff) offset++;
    if (offset >= buf.length) break;
    const marker = buf[offset++];
    if (marker === 0xd9) {
      sawEoi = true;
      break;
    }
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }
    if (offset + 2 > buf.length) throw new Error('Truncated JPEG marker length.');
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) throw new Error('Invalid JPEG segment length.');
    if (marker === 0xdb) {
      if (segLen < 3) throw new Error('Truncated JPEG DQT segment.');
      let tPos = offset + 2;
      const tEnd = offset + segLen;
      while (tPos < tEnd) {
        const pqTq = buf[tPos++];
        const pq = pqTq >> 4;
        const tq = pqTq & 0x0f;
        const tableBytes = pq === 0 ? 64 : pq === 1 ? 128 : 0;
        if (!tableBytes || tq > 3 || tPos + tableBytes > tEnd) {
          throw new Error('Malformed JPEG DQT quantization table.');
        }
        dqtIds.add(tq);
        tPos += tableBytes;
      }
    }
    if (SOF_MARKERS.has(marker)) {
      if (segLen < 8) throw new Error('Truncated JPEG SOF segment.');
      height = buf.readUInt16BE(offset + 3);
      width = buf.readUInt16BE(offset + 5);
      const nf = buf[offset + 7];
      if (nf < 1 || 8 + nf * 3 > segLen) throw new Error('Malformed JPEG SOF component table.');
      for (let c = 0; c < nf; c++) {
        sofTableIds.add(buf[offset + 8 + c * 3 + 2]);
      }
      if (width <= 0 || height <= 0) throw new Error(`Invalid JPEG dimensions (${width}x${height}).`);
      sawSof = true;
    }
    offset += segLen;
    if (marker === 0xda) {
      sawSos = true;
      const scanStart = offset;
      let entropyBytes = 0;
      while (offset < buf.length) {
        if (buf[offset] === 0xff) {
          let nextIdx = offset + 1;
          while (nextIdx < buf.length && buf[nextIdx] === 0xff) nextIdx++;
          if (nextIdx >= buf.length) {
            offset = buf.length;
            break;
          }
          const nextMarker = buf[nextIdx];
          if (nextMarker === 0x00 || (nextMarker >= 0xd0 && nextMarker <= 0xd7)) {
            entropyBytes++;
            offset = nextIdx + 1;
            continue;
          }
          if (nextMarker === 0xd9) {
            hasEntropyData = entropyBytes > 0 || offset > scanStart;
            sawEoi = true;
            offset = nextIdx + 1;
            break;
          }
          hasEntropyData = entropyBytes > 0 || offset > scanStart;
          break;
        }
        entropyBytes++;
        offset++;
      }
      if (sawEoi) break;
    }
  }

  if (!sawSof) throw new Error('JPEG missing SOF frame dimensions.');
  if (dqtIds.size === 0) throw new Error('JPEG missing DQT quantization table.');
  for (const id of sofTableIds) {
    if (!dqtIds.has(id)) throw new Error(`JPEG missing DQT quantization table ${id}.`);
  }
  if (!sawSos || !hasEntropyData) throw new Error('JPEG missing entropy-coded scan data (truncated or header-only).');
  if (!sawEoi) throw new Error('JPEG missing EOI end marker (truncated file).');
  return { format: 'jpeg', width, height };
}

function parseWebpDimensions(buf) {
  if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('Invalid WebP header.');
  }
  const riffSize = buf.readUInt32LE(4);
  if (riffSize < 12 || riffSize + 8 > buf.length || buf.length - (riffSize + 8) > 1) {
    throw new Error(`WebP RIFF size mismatch (header declares ${riffSize + 8} bytes, file has ${buf.length}).`);
  }
  const streamEnd = Math.min(buf.length, riffSize + 8);
  let offset = 12;
  let width = 0;
  let height = 0;
  let hasVp8x = false;
  let hasImagePayload = false;

  while (offset + 8 <= streamEnd) {
    const chunkType = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkSize;
    if (dataEnd > streamEnd) {
      throw new Error(`Truncated WebP chunk "${chunkType}".`);
    }
    if (chunkType === 'VP8X') {
      if (chunkSize < 10) throw new Error('Invalid VP8X WebP chunk.');
      width = 1 + (buf[dataStart + 4] | (buf[dataStart + 5] << 8) | (buf[dataStart + 6] << 16));
      height = 1 + (buf[dataStart + 7] | (buf[dataStart + 8] << 8) | (buf[dataStart + 9] << 16));
      hasVp8x = true;
    } else if (chunkType === 'VP8L') {
      if (chunkSize < 5 || buf[dataStart] !== 0x2f) {
        throw new Error('Invalid VP8L WebP chunk.');
      }
      if (!width || !height) {
        const b1 = buf[dataStart + 1];
        const b2 = buf[dataStart + 2];
        const b3 = buf[dataStart + 3];
        const b4 = buf[dataStart + 4];
        width = 1 + (((b2 & 0x3f) << 8) | b1);
        height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
      }
      hasImagePayload = true;
    } else if (chunkType === 'VP8 ') {
      if (chunkSize <= 10) throw new Error('Invalid VP8 WebP chunk (missing frame bitstream).');
      if (buf[dataStart + 3] !== 0x9d || buf[dataStart + 4] !== 0x01 || buf[dataStart + 5] !== 0x2a) {
        throw new Error('Invalid VP8 WebP sync code.');
      }
      const frameTag = buf[dataStart] | (buf[dataStart + 1] << 8) | (buf[dataStart + 2] << 16);
      const isKeyFrame = (frameTag & 1) === 0;
      const firstPartitionLen = frameTag >>> 5;
      if (!isKeyFrame || firstPartitionLen === 0 || 10 + firstPartitionLen > chunkSize) {
        throw new Error('Invalid VP8 WebP bitstream payload.');
      }
      if (!width || !height) {
        width = buf.readUInt16LE(dataStart + 6) & 0x3fff;
        height = buf.readUInt16LE(dataStart + 8) & 0x3fff;
      }
      hasImagePayload = true;
    } else if (chunkType === 'ANMF') {
      if (chunkSize < 16) throw new Error('Invalid WebP ANMF frame chunk.');
      hasImagePayload = true;
    }
    offset = dataEnd + (chunkSize & 1);
  }

  if (!hasImagePayload) {
    throw new Error(hasVp8x ? 'WebP contains header/ANIM metadata only without image frames.' : 'WebP missing image payload chunk.');
  }
  if (width <= 0 || height <= 0) {
    throw new Error(`Invalid WebP dimensions (${width}x${height}).`);
  }
  return { format: 'webp', width, height };
}

function normalizeText(value) {
  return String(value || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function containsRequiredFact(haystackNorm, reqRaw) {
  const reqNorm = normalizeText(reqRaw);
  if (!reqNorm) return false;
  const escaped = reqNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let startGuard = '';
  if (/^\d/.test(reqNorm)) startGuard = '(?<![\\p{L}\\p{N}])(?<!\\d[.,:])';
  else if (/^\p{L}/u.test(reqNorm)) startGuard = '(?<![\\p{L}\\p{N}])';
  let endGuard = '';
  if (/\d$/.test(reqNorm)) endGuard = '(?![\\p{L}\\p{N}]|[.,:]\\d)';
  else if (/\p{L}$/u.test(reqNorm)) endGuard = '(?![\\p{L}\\p{N}])';
  const re = new RegExp(`${startGuard}${escaped}${endGuard}`, 'iu');
  return re.test(haystackNorm);
}

function normalizeRequireList(raw) {
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : [raw];
  return [...new Set(arr.filter((s) => typeof s === 'string').map((s) => s.trim()).filter(Boolean))];
}

function resolvePrintHtmlUrl(target) {
  if (/^https?:\/\//i.test(target)) {
    return { url: target, localTarget: null };
  }
  const resolvedPath = /^file:\/\//i.test(target) ? fileURLToPath(target) : target;
  const abs = path.resolve(resolvedPath);
  if (!fs.existsSync(abs)) throw new Error(`Target does not exist: ${target}`);
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    const idx = path.join(abs, 'index.html');
    if (!fs.existsSync(idx)) throw new Error(`No index.html found in directory: ${target}`);
    return { url: pathToFileURL(idx).href, localTarget: abs };
  }
  return { url: pathToFileURL(abs).href, localTarget: abs };
}

/**
 * Check a flat raster image (PNG/JPEG/WebP) purely for integrity and pixel dimensions.
 * Never claims OCR or automated text/contrast verification on flat images.
 */
export function inspectRasterImage(filePath, opts = {}) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    throw new Error(`Image file does not exist: ${filePath}`);
  }
  const ext = path.extname(abs).toLowerCase();
  const buf = fs.readFileSync(abs);
  const sha256 = sha256Buffer(buf);
  const findings = [];
  let meta = null;

  try {
    if (ext === '.png') meta = parsePngDimensions(buf);
    else if (ext === '.jpg' || ext === '.jpeg') meta = parseJpegDimensions(buf);
    else if (ext === '.webp') meta = parseWebpDimensions(buf);
    else throw new Error(`Unsupported raster extension "${ext}".`);
  } catch (err) {
    findings.push({ rule: 'invalid_image_file', severity: 'error', detail: err.message });
  }

  if (meta) {
    if (opts.width !== undefined && meta.width !== opts.width) {
      findings.push({
        rule: 'exact_dimension_mismatch',
        severity: 'error',
        detail: `Image width ${meta.width}px does not match required ${opts.width}px.`,
      });
    }
    if (opts.height !== undefined && meta.height !== opts.height) {
      findings.push({
        rule: 'exact_dimension_mismatch',
        severity: 'error',
        detail: `Image height ${meta.height}px does not match required ${opts.height}px.`,
      });
    }
    if (opts.minWidth !== undefined && meta.width < opts.minWidth) {
      findings.push({
        rule: 'min_dimension_not_met',
        severity: 'error',
        detail: `Image width ${meta.width}px is below minimum ${opts.minWidth}px.`,
      });
    }
    if (opts.minHeight !== undefined && meta.height < opts.minHeight) {
      findings.push({
        rule: 'min_dimension_not_met',
        severity: 'error',
        detail: `Image height ${meta.height}px is below minimum ${opts.minHeight}px.`,
      });
    }
  }

  const requireText = normalizeRequireList(opts.requireText);
  if (requireText.length > 0) {
    findings.push({
      rule: 'flat_image_cannot_verify_text',
      severity: 'error',
      detail: `Cannot verify required text (${requireText.join('; ')}) on a flat raster image without OCR; inspect via blind cold read or provide the HTML source.`,
    });
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warn').length;
  const result = {
    kind: 'mira-print-receipt',
    ok: errors === 0,
    mode: 'raster',
    target: abs,
    verifiedAt: new Date().toISOString(),
    format: meta?.format || ext.slice(1),
    dimensions: meta ? { width: meta.width, height: meta.height, aspectRatio: Number((meta.width / meta.height).toFixed(4)) } : null,
    files: [{ path: path.basename(abs), sha256 }],
    automatedChecks: ['file_integrity', 'dimensions', 'aspect_ratio'],
    coldReadRequired: ['textContrast', 'safeMargins', 'thumbnailHierarchy', 'spellingAndFacts'],
    honestNote: 'Flat raster image checked for file integrity and pixel dimensions only; contrast, safe margins, thumbnail hierarchy, and spelling require blind cold-read/human review (no OCR).',
    findings,
    summary: { errors, warnings, filesChecked: 1 },
    receiptSha256: '',
  };
  result.receiptSha256 = computePrintReceiptSha256(result);
  return result;
}

/**
 * Render and verify an HTML or SVG print, poster, flyer, or campaign target in Chromium.
 * Uses real rendered pixel-diff screenshots for visibility and SVG contrast.
 * Fails closed if the browser cannot launch.
 */
export async function verifyPrintHtml(target, opts = {}) {
  const width = opts.width === undefined ? 1080 : Number(opts.width);
  const height = opts.height === undefined ? 1350 : Number(opts.height);
  const bleed = opts.bleed === undefined ? 0 : Number(opts.bleed);
  const safeMargin = opts.safeMargin === undefined ? 36 : Number(opts.safeMargin);
  const minScaledHeadlinePx = opts.minScaledHeadlinePx === undefined ? 12 : Number(opts.minScaledHeadlinePx);
  const minScaledTextPx = opts.minScaledTextPx === undefined ? 5.5 : Number(opts.minScaledTextPx);
  const requireText = normalizeRequireList(opts.requireText);

  if (!Number.isInteger(width) || width < 100 || width > 10000) {
    throw new Error(`Invalid --width (${opts.width}): expected integer 100..10000.`);
  }
  if (!Number.isInteger(height) || height < 100 || height > 10000) {
    throw new Error(`Invalid --height (${opts.height}): expected integer 100..10000.`);
  }
  if (!Number.isInteger(bleed) || bleed < 0 || bleed > 500) {
    throw new Error(`Invalid --bleed (${opts.bleed}): expected integer 0..500.`);
  }
  if (!Number.isInteger(safeMargin) || safeMargin < 0 || safeMargin > 500) {
    throw new Error(`Invalid --safe-margin (${opts.safeMargin}): expected integer 0..500.`);
  }
  const inset = bleed + safeMargin;
  if (2 * inset >= Math.min(width, height)) {
    throw new Error(`Combined bleed + safeMargin (${inset}px per side) leaves no printable area inside ${width}x${height}px.`);
  }

  const { url, localTarget } = resolvePrintHtmlUrl(target);
  const isLocalDir = Boolean(localTarget && fs.statSync(localTarget).isDirectory());
  let files = isLocalDir
    ? collectSourceFiles(localTarget).entries.map((entry) => ({
      path: entry.relPath,
      sha256: sha256Buffer(fs.readFileSync(entry.absPath)),
    }))
    : [];

  const findings = [];
  const scale = Math.min(1, 320 / width);
  const launcher = opts.launchBrowser || defaultLaunchBrowser;
  let browser = null;
  let measurements = null;
  const loadedLocalUrls = new Set();

  try {
    browser = await launcher();
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const runtimeErrors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') runtimeErrors.push(msg.text()); });
    page.on('pageerror', (err) => runtimeErrors.push(err.message));
    page.on('requestfinished', (req) => {
      const reqUrl = req.url();
      if (reqUrl.startsWith('file://')) loadedLocalUrls.add(reqUrl);
    });

    const response = await page.goto(url, { waitUntil: 'load', timeout: opts.timeoutMs || 20000 });
    if (response && !response.ok()) {
      findings.push({ rule: 'browser_runtime_error', severity: 'error', detail: `HTTP ${response.status()}` });
    }
    const contentType = await page.evaluate(() => document.contentType || '');
    if (/^image\/(?!svg\+xml\b)/i.test(contentType)) {
      findings.push({
        rule: 'flat_image_not_html',
        severity: 'error',
        detail: `Target returned ${contentType} instead of HTML; pass the local raster image path for dimension/integrity checking.`,
      });
    } else {
      await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 3000))]));
      await page.evaluate(async () => {
        for (const anim of document.getAnimations()) {
          anim.pause();
          try { anim.currentTime = 0; } catch {}
        }
        const lazy = [...document.images].filter((img) => img.loading === 'lazy' && !img.complete && img.checkVisibility());
        if (lazy.length) {
          await Promise.race([
            Promise.allSettled(lazy.map((img) => { img.loading = 'eager'; return img.decode(); })),
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ]);
        }
        for (const anim of document.getAnimations()) {
          anim.pause();
          try { anim.currentTime = 0; } catch {}
        }
      });

      const isStandaloneSvg = /^image\/svg\+xml\b/i.test(contentType);

      // Kill CSS transitions persistently BEFORE any screenshots or inspectPage run (including high-specificity !important author rules).
      await page.evaluate((asSvg) => {
        const el = asSvg
          ? document.createElementNS('http://www.w3.org/2000/svg', 'style')
          : document.createElement('style');
        el.setAttribute('data-mira-no-transition', '1');
        el.textContent = '*, *::before, *::after { transition: none !important; transition-duration: 0s !important; transition-delay: 0s !important; }';
        (document.head || document.documentElement).appendChild(el);
        void document.documentElement.getBoundingClientRect();
        for (const node of document.querySelectorAll('*')) {
          if (!node.style || typeof node.style.setProperty !== 'function') continue;
          const cs = getComputedStyle(node);
          const prop = (cs.transitionProperty || '').trim().toLowerCase();
          const hasDur = (cs.transitionDuration || '').split(',').some((d) => parseFloat(d) > 0);
          const hasDelay = (cs.transitionDelay || '').split(',').some((d) => parseFloat(d) > 0);
          if (prop !== 'none' && (hasDur || hasDelay)) {
            node.style.setProperty('transition', 'none', 'important');
            node.style.setProperty('transition-duration', '0s', 'important');
            node.style.setProperty('transition-delay', '0s', 'important');
          }
        }
        for (const anim of document.getAnimations()) {
          anim.pause();
          try { anim.currentTime = 0; } catch {}
        }
        void document.documentElement.getBoundingClientRect();
      }, isStandaloneSvg);

      const withInlineSvgOverrides = async (props, fn) => {
        const saved = await page.evaluate((styleProps) => {
          const nodes = [...document.querySelectorAll('svg text, svg tspan')];
          const records = nodes.map((el) => {
            const prev = {};
            for (const key of Object.keys(styleProps)) {
              prev[key] = [el.style.getPropertyValue(key), el.style.getPropertyPriority(key)];
              el.style.setProperty(key, styleProps[key], 'important');
            }
            return prev;
          });
          return records;
        }, props);
        try {
          return await fn();
        } finally {
          await page.evaluate(({ styleProps, records }) => {
            const nodes = [...document.querySelectorAll('svg text, svg tspan')];
            for (let i = 0; i < nodes.length && i < records.length; i++) {
              const el = nodes[i];
              const prev = records[i];
              for (const key of Object.keys(styleProps)) {
                const [val, prio] = prev[key];
                if (val) el.style.setProperty(key, val, prio);
                else el.style.removeProperty(key);
              }
            }
          }, { styleProps: props, records: saved }).catch(() => {});
        }
      };

      const takeShot = async (cssText, { svgProps = null, hideClipText = false } = {}) => {
        let styleEl = null;
        if (hideClipText) {
          await page.evaluate(() => {
            for (const el of document.querySelectorAll('*')) {
              const st = getComputedStyle(el);
              if (st.backgroundClip === 'text' || st.webkitBackgroundClip === 'text') {
                el.setAttribute('data-mira-clip-text', '1');
              }
            }
          });
        }
        if (cssText) {
          styleEl = await page.evaluateHandle(({ css, asSvg }) => {
            const el = asSvg
              ? document.createElementNS('http://www.w3.org/2000/svg', 'style')
              : document.createElement('style');
            el.textContent = css;
            (document.head || document.documentElement).appendChild(el);
            return el;
          }, { css: cssText, asSvg: isStandaloneSvg });
        }
        const capture = async () => (await page.screenshot({
          fullPage: !isStandaloneSvg,
          scale: 'css',
          animations: 'allow',
        })).toString('base64');
        try {
          return svgProps ? await withInlineSvgOverrides(svgProps, capture) : await capture();
        } finally {
          if (styleEl) {
            await styleEl.evaluate((el) => el.remove()).catch(() => {});
            await styleEl.dispose().catch(() => {});
          }
          if (hideClipText) {
            await page.evaluate(() => {
              for (const el of document.querySelectorAll('[data-mira-clip-text="1"]')) {
                el.removeAttribute('data-mira-clip-text');
              }
            }).catch(() => {});
          }
        }
      };

      // Capture real rendered pixels at t=0 (transitions killed, animations paused at 0).
      const actualShot = await takeShot(null);
      const noTextShot = await takeShot(
        '* { -webkit-text-fill-color: transparent !important; color: transparent !important; -webkit-text-stroke-color: transparent !important; text-shadow: none !important; } ' +
        '[data-mira-clip-text="1"] { background-image: none !important; background-color: transparent !important; }',
        { svgProps: { fill: 'transparent', stroke: 'transparent' }, hideClipText: true }
      );

      const svgCount = await page.evaluate(() => document.querySelectorAll('svg text').length);
      let svgBlackShot = null;
      let svgWhiteShot = null;
      if (svgCount > 0) {
        svgBlackShot = await takeShot(null, {
          svgProps: { fill: '#000000', 'fill-opacity': '1', opacity: '1', stroke: 'none' },
        });
        svgWhiteShot = await takeShot(null, {
          svgProps: { fill: '#ffffff', 'fill-opacity': '1', opacity: '1', stroke: 'none' },
        });
      }

      measurements = await page.evaluate(async ({
        canvasW, canvasH, marginInset, thumbScale, minHeadPx, minTextPx,
        actualShot, noTextShot, svgBlackShot, svgWhiteShot,
      }) => {
        const issues = [];
        const strokedTransparentSnippets = [];
        const root = document.body || document.documentElement;
        const hasBody = Boolean(document.body);
        const scrollW = document.documentElement.scrollWidth;
        const scrollH = document.documentElement.scrollHeight;
        if (scrollW > canvasW + 1) {
          issues.push({
            rule: 'canvas_horizontal_overflow',
            severity: 'error',
            detail: `Content width ${Math.round(scrollW)}px overflows ${canvasW}px canvas.`,
          });
        }
        if (scrollH > canvasH + 1) {
          issues.push({
            rule: 'canvas_vertical_overflow',
            severity: 'error',
            detail: `Content height ${Math.round(scrollH)}px overflows ${canvasH}px canvas.`,
          });
        }

        const canvas = document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        async function decodeShot(data) {
          const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);
          img.close();
          return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        }
        const actualPx = await decodeShot(actualShot);
        const noTextPx = await decodeShot(noTextShot);
        const shotW = canvas.width;
        const shotH = canvas.height;
        const svgDarkPx = svgBlackShot ? await decodeShot(svgBlackShot) : null;
        const svgLightPx = svgWhiteShot ? await decodeShot(svgWhiteShot) : null;

        const linear = (c) => (c <= 10.31475 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4);
        const lum = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
        const contrastRatio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

        const parseBgAlpha = (css) => {
          if (!css || css === 'transparent') return 0;
          const m = css.match(/rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*([\d.]+))?\s*\)/i);
          if (!m) return 0;
          return m[1] === undefined ? 1 : parseFloat(m[1]);
        };

        const countChangedPixels = (rect, minDiff = 8, minContrast = 1.0, stopAt = 3) => {
          const x0 = Math.max(0, Math.floor(rect.left + scrollX));
          const x1 = Math.min(shotW, Math.ceil(rect.right + scrollX));
          const y0 = Math.max(0, Math.floor(rect.top + scrollY));
          const y1 = Math.min(shotH, Math.ceil(rect.bottom + scrollY));
          if (x1 <= x0 || y1 <= y0) return 0;
          let changed = 0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = 4 * (y * shotW + x);
              const dr = Math.abs(actualPx[i] - noTextPx[i]);
              const dg = Math.abs(actualPx[i + 1] - noTextPx[i + 1]);
              const db = Math.abs(actualPx[i + 2] - noTextPx[i + 2]);
              if (dr >= minDiff || dg >= minDiff || db >= minDiff) {
                if (minContrast > 1.0) {
                  const aY = lum(actualPx[i], actualPx[i + 1], actualPx[i + 2]);
                  const bY = lum(noTextPx[i], noTextPx[i + 1], noTextPx[i + 2]);
                  if (contrastRatio(aY, bY) < minContrast) continue;
                }
                changed++;
                if (changed >= stopAt) return changed;
              }
            }
          }
          return changed;
        };

        const samplePeakContrast = (rects) => {
          const ratios = [];
          for (const rect of rects) {
            const x0 = Math.max(0, Math.floor(rect.left + scrollX));
            const x1 = Math.min(shotW, Math.ceil(rect.right + scrollX));
            const y0 = Math.max(0, Math.floor(rect.top + scrollY));
            const y1 = Math.min(shotH, Math.ceil(rect.bottom + scrollY));
            for (let y = y0; y < y1; y++) {
              for (let x = x0; x < x1; x++) {
                const i = 4 * (y * shotW + x);
                const dr = Math.abs(actualPx[i] - noTextPx[i]);
                const dg = Math.abs(actualPx[i + 1] - noTextPx[i + 1]);
                const db = Math.abs(actualPx[i + 2] - noTextPx[i + 2]);
                if (dr >= 8 || dg >= 8 || db >= 8) {
                  const aY = lum(actualPx[i], actualPx[i + 1], actualPx[i + 2]);
                  const bY = lum(noTextPx[i], noTextPx[i + 1], noTextPx[i + 2]);
                  ratios.push(contrastRatio(aY, bY));
                }
              }
            }
          }
          if (!ratios.length) return null;
          ratios.sort((a, b) => a - b);
          return ratios[Math.min(ratios.length - 1, Math.floor(ratios.length * 0.9))];
        };

        const isDirectDecorative = (el) => el.hasAttribute('data-bleed') || el.hasAttribute('data-background');

        const effectiveOpacity = (el) => {
          let op = 1;
          for (let node = el; node; node = node.parentElement) {
            const st = getComputedStyle(node);
            const val = parseFloat(st.opacity);
            if (Number.isFinite(val)) op *= val;
          }
          return op;
        };

        const isOccludedBySolidElement = (rect, targetEl) => {
          const cx = Math.min(canvasW - 1, Math.max(0, rect.left + rect.width / 2));
          const cy = Math.min(canvasH - 1, Math.max(0, rect.top + rect.height / 2));
          if (rect.width <= 0 || rect.height <= 0 || cx < 0 || cy < 0) return true;
          let hitTarget = targetEl;
          while (hitTarget && hitTarget.parentElement && getComputedStyle(hitTarget).display === 'contents') {
            hitTarget = hitTarget.parentElement;
          }
          const stack = document.elementsFromPoint(cx, cy);
          for (const topEl of stack) {
            if (topEl === hitTarget) return false;
            if (topEl.contains(hitTarget)) continue;
            const st = getComputedStyle(topEl);
            if (parseBgAlpha(st.backgroundColor) >= 0.95 && effectiveOpacity(topEl) >= 0.95) {
              return true;
            }
          }
          return false;
        };

        const getTransformScale = (el) => {
          let total = new DOMMatrixReadOnly();
          let extraX = 1;
          let extraY = 1;
          const chain = [];
          for (let node = el; node; node = node.parentElement) chain.push(node);
          for (let i = chain.length - 1; i >= 0; i--) {
            const st = getComputedStyle(chain[i]);
            const tf = st.transform;
            if (tf && tf !== 'none') {
              try { total = total.multiply(new DOMMatrixReadOnly(tf)); } catch {}
            }
            const sc = st.scale;
            if (sc && sc !== 'none') {
              const parts = sc.trim().split(/\s+/).map(parseFloat).filter(Number.isFinite);
              if (parts.length === 1) {
                extraX *= Math.abs(parts[0]);
                extraY *= Math.abs(parts[0]);
              } else if (parts.length >= 2) {
                extraX *= Math.abs(parts[0]);
                extraY *= Math.abs(parts[1]);
              }
            }
            const z = st.zoom;
            if (z && z !== 'normal' && z !== '1') {
              const zv = parseFloat(z);
              if (Number.isFinite(zv) && zv > 0) {
                extraX *= zv;
                extraY *= zv;
              }
            }
          }
          const sx = Math.hypot(total.a, total.b) * extraX;
          const sy = Math.hypot(total.c, total.d) * extraY;
          const s = Math.min(sx, sy);
          return Number.isFinite(s) && s > 0 ? s : 1;
        };

        const checkRectMargin = (rect, label) => {
          if (!rect || rect.width <= 0 || rect.height <= 0) return;
          const tol = 0.5;
          if (
            rect.left < marginInset - tol ||
            rect.top < marginInset - tol ||
            rect.right > canvasW - marginInset + tol ||
            rect.bottom > canvasH - marginInset + tol
          ) {
            issues.push({
              rule: 'safe_margin_violation',
              severity: 'error',
              detail: `${label} (${Math.round(rect.left)},${Math.round(rect.top)}..${Math.round(rect.right)},${Math.round(rect.bottom)}) intrudes inside ${marginInset}px safe margin.`,
            });
          }
        };

        const checkTextClippedByAncestors = (rect, el, text, renderedSize) => {
          let posAnchor = null;
          for (let anc = el; anc && anc !== document.body && anc !== document.documentElement; anc = anc.parentElement) {
            if (posAnchor) {
              const posSt = getComputedStyle(posAnchor);
              if (posSt.position === 'fixed') return;
              if (posSt.position === 'absolute') {
                const op = posAnchor.offsetParent;
                if (!op || op === document.body || op === document.documentElement) return;
                if (anc !== op && !anc.contains(op)) continue;
              }
            }
            const st = getComputedStyle(anc);
            const clipsX = st.overflowX === 'hidden' || st.overflowX === 'clip';
            const clipsY = st.overflowY === 'hidden' || st.overflowY === 'clip';
            if (clipsX || clipsY) {
              const ar = anc.getBoundingClientRect();
              const xTol = 2;
              const glyphOverhang = Math.max(2, renderedSize * 0.25);
              const yTol = anc.scrollHeight <= anc.clientHeight + glyphOverhang ? glyphOverhang : 2;
              const clipped =
                (clipsX && (rect.left < ar.left - xTol || rect.right > ar.right + xTol)) ||
                (clipsY && (rect.top < ar.top - yTol || rect.bottom > ar.bottom + yTol));
              if (clipped) {
                issues.push({
                  rule: 'clipped_text',
                  severity: 'error',
                  detail: `Text "${text.slice(0, 32)}" is clipped by <${anc.localName}>.`,
                });
                return;
              }
            }
            posAnchor = anc;
          }
        };

        const nearestBlockContainer = (el) => {
          let cur = el;
          while (cur && cur !== root) {
            const disp = getComputedStyle(cur).display;
            if (disp && !disp.startsWith('inline') && disp !== 'contents') return cur;
            cur = cur.parentElement;
          }
          return root;
        };

        const extractVisibleSlice = (node, el, rawText, charRange) => {
          if (rawText.length <= 200) {
            let out = '';
            for (let idx = 0; idx < rawText.length; idx++) {
              const ch = rawText[idx];
              if (/\s/.test(ch)) {
                out += ch;
                continue;
              }
              charRange.setStart(node, idx);
              charRange.setEnd(node, idx + 1);
              const cr = charRange.getBoundingClientRect();
              if (!cr.width || !cr.height) continue;
              if (isOccludedBySolidElement(cr, el)) continue;
              if (countChangedPixels(cr, 8, 1.5, 1) >= 1) {
                out += ch;
              }
            }
            return out;
          }
          // Chunk by words for very long text nodes to stay fast while still catching partial overlays.
          let out = '';
          const tokenRe = /\s+|[^\s]+/g;
          let m;
          while ((m = tokenRe.exec(rawText)) !== null) {
            const tok = m[0];
            if (/^\s+$/.test(tok)) {
              out += tok;
              continue;
            }
            charRange.setStart(node, m.index);
            charRange.setEnd(node, m.index + tok.length);
            const wr = charRange.getBoundingClientRect();
            if (!wr.width || !wr.height) continue;
            if (isOccludedBySolidElement(wr, el)) continue;
            if (countChangedPixels(wr, 8, 1.5, 1) >= 1) {
              out += tok;
            }
          }
          return out;
        };

        let maxFontPx = 0;
        let minFontPx = Infinity;
        let htmlTextNodeCount = 0;
        let svgTextCount = 0;
        let visibleTextBuffer = '';
        let lastBlockEl = null;
        let sawBreak = false;

        // Temporarily enable pointer-events:auto so elementsFromPoint catches pointer-events:none overlays.
        const peStyle = document.createElementNS ? document.createElement('style') : null;
        if (peStyle && hasBody) {
          peStyle.textContent = '* { pointer-events: auto !important; }';
          (document.head || document.documentElement).appendChild(peStyle);
        }

        try {
          if (hasBody) {
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
            const range = document.createRange();
            const charRange = document.createRange();
            while (walker.nextNode()) {
              const node = walker.currentNode;
              if (node.nodeType === Node.ELEMENT_NODE) {
                if (node.localName === 'br') sawBreak = true;
                continue;
              }
              const rawText = node.textContent || '';
              const text = rawText.replace(/\s+/g, ' ').trim();
              const el = node.parentElement;
              if (!text || !el || el.closest('script,style,noscript,template,option,svg')) continue;
              const st = getComputedStyle(el);
              if (st.visibility !== 'visible') continue;
              let visEl = el;
              while (visEl && visEl.parentElement && getComputedStyle(visEl).display === 'contents') {
                visEl = visEl.parentElement;
              }
              if (visEl && !visEl.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
              if (effectiveOpacity(el) <= 0.05) continue;
              const rawFontSize = parseFloat(st.fontSize);
              const renderedSize = Number.isFinite(rawFontSize) ? rawFontSize * getTransformScale(el) : 0;

              if (renderedSize > 0) {
                htmlTextNodeCount++;
                if (renderedSize > maxFontPx) maxFontPx = renderedSize;
                if (renderedSize < minFontPx) minFontPx = renderedSize;
                if (renderedSize * thumbScale < minTextPx) {
                  issues.push({
                    rule: 'thumbnail_text_unreadable',
                    severity: 'error',
                    detail: `"${text.slice(0, 40)}" renders at ${renderedSize.toFixed(1)}px (${(renderedSize * thumbScale).toFixed(1)}px at 320px thumbnail, minimum ${minTextPx}px).`,
                  });
                }
              }

              range.selectNodeContents(node);
              const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
              for (const rect of rects) {
                checkRectMargin(rect, `Text "${text.slice(0, 32)}"`);
                checkTextClippedByAncestors(rect, el, text, renderedSize || rawFontSize || 16);
              }

              const keptSlice = extractVisibleSlice(node, el, rawText, charRange);
              const keptTrim = keptSlice.replace(/\s+/g, ' ').trim();
              if (keptTrim) {
                const blockEl = nearestBlockContainer(el);
                if (blockEl === lastBlockEl) {
                  visibleTextBuffer += (sawBreak ? ' ' : '') + keptSlice;
                } else {
                  visibleTextBuffer += (visibleTextBuffer ? ' ' : '') + keptSlice;
                  lastBlockEl = blockEl;
                }
                sawBreak = false;

                // Real rendered contrast floor across visible alphanumeric text pixels (skip decorative emoji-only runs).
                const peak = /[\p{L}\p{N}]/u.test(text) ? samplePeakContrast(rects) : null;
                const weight = Number(st.fontWeight) || 400;
                const big = renderedSize >= 24 || (renderedSize >= 18.66 && weight >= 700);
                const minimum = big ? 3 : 4.5;
                if (peak !== null && peak < minimum) {
                  const trunc = Math.floor(peak * 100) / 100;
                  issues.push({
                    rule: 'wcag_contrast_failure',
                    severity: 'error',
                    detail: `"${text.slice(0, 40)}" renders at ${trunc}:1 (minimum ${minimum}:1).`,
                  });
                } else if (peak !== null && peak >= minimum) {
                  const fillColor = st.webkitTextFillColor || st.color || '';
                  const isTransparentFill = parseBgAlpha(fillColor) === 0;
                  const strokeW = parseFloat(st.webkitTextStrokeWidth) || 0;
                  if (isTransparentFill && strokeW > 0) {
                    strokedTransparentSnippets.push(text.slice(0, 45));
                  }
                }
              }
            }
          }
        } finally {
          if (peStyle) peStyle.remove();
        }

        const extractSvgTextWithBreaks = (textEl) => {
          let buf = '';
          let prevRect = null;
          const svgRange = document.createRange();
          const walker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            const raw = node.textContent || '';
            if (!raw) continue;
            if (!raw.trim()) {
              buf += raw;
              continue;
            }
            svgRange.selectNodeContents(node);
            const r = svgRange.getBoundingClientRect();
            if (prevRect && r.width > 0 && r.height > 0 && buf && !/\s$/.test(buf) && !/^\s/.test(raw)) {
              const minH = Math.min(prevRect.height, r.height);
              const lineBreak =
                r.top >= prevRect.bottom - minH * 0.25 ||
                prevRect.top >= r.bottom - minH * 0.25 ||
                (r.left < prevRect.right - Math.min(prevRect.width, minH) * 0.5 && Math.abs(r.top - prevRect.top) > minH * 0.4);
              const wordGap = r.left - prevRect.right > Math.max(6, minH * 0.2);
              if (lineBreak || wordGap) {
                buf += ' ';
              }
            }
            buf += raw;
            if (r.width > 0 && r.height > 0) prevRect = r;
          }
          return buf.replace(/\s+/g, ' ').trim();
        };

        // SVG <text> checks: rendered size via getScreenCTM(), safe margins, real pixel visibility & contrast
        const svgNodes = document.querySelectorAll('svg text');
        for (const textEl of svgNodes) {
          const text = extractSvgTextWithBreaks(textEl);
          if (!text || !textEl.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          const st = getComputedStyle(textEl);
          const rawFillOp = parseFloat(st.fillOpacity);
          const fillOp = Number.isFinite(rawFillOp) ? rawFillOp : 1;
          if (effectiveOpacity(textEl) <= 0.05 || fillOp <= 0.05) continue;
          const rect = textEl.getBoundingClientRect();
          if (!rect.width || !rect.height) continue;
          svgTextCount++;
          const ctm = typeof textEl.getScreenCTM === 'function' ? textEl.getScreenCTM() : null;
          const svgScale = ctm ? Math.min(Math.hypot(ctm.a, ctm.b), Math.hypot(ctm.c, ctm.d)) : 1;
          const renderedSize = (parseFloat(st.fontSize) || 0) * svgScale;
          if (renderedSize > 0) {
            if (renderedSize > maxFontPx) maxFontPx = renderedSize;
            if (renderedSize < minFontPx) minFontPx = renderedSize;
            if (renderedSize * thumbScale < minTextPx) {
              issues.push({
                rule: 'thumbnail_text_unreadable',
                severity: 'error',
                detail: `SVG "${text.slice(0, 40)}" renders at ${renderedSize.toFixed(1)}px (${(renderedSize * thumbScale).toFixed(1)}px at 320px thumbnail, minimum ${minTextPx}px).`,
              });
            }
          }
          checkRectMargin(rect, `SVG text "${text.slice(0, 32)}"`);
          if (countChangedPixels(rect, 8, 1.5, 3) >= 3) {
            visibleTextBuffer += (visibleTextBuffer ? ' ' : '') + text;
            lastBlockEl = textEl;
          }

          // Real rendered contrast probe for unoccluded SVG text (handles solid fills, url(#gradients), !important, fill-opacity).
          if (svgDarkPx && svgLightPx) {
            const x0 = Math.max(0, Math.floor(rect.left + scrollX));
            const x1 = Math.min(shotW, Math.ceil(rect.right + scrollX));
            const y0 = Math.max(0, Math.floor(rect.top + scrollY));
            const y1 = Math.min(shotH, Math.ceil(rect.bottom + scrollY));
            let maxDiff = 0;
            const samples = [];
            for (let y = y0; y < y1; y++) {
              for (let x = x0; x < x1; x++) {
                const i = 4 * (y * shotW + x);
                const diff = svgLightPx[i] - svgDarkPx[i];
                if (diff >= 8) {
                  if (diff > maxDiff) maxDiff = diff;
                  samples.push([i, diff]);
                }
              }
            }
            if (maxDiff >= 8) {
              const coreThresh = maxDiff * 0.85;
              const ratios = [];
              for (const [i, diff] of samples) {
                if (diff < coreThresh) continue;
                const aY = lum(actualPx[i], actualPx[i + 1], actualPx[i + 2]);
                const bY = lum(noTextPx[i], noTextPx[i + 1], noTextPx[i + 2]);
                ratios.push(contrastRatio(aY, bY));
              }
              if (ratios.length > 0) {
                ratios.sort((a, b) => a - b);
                const peak = ratios[Math.min(ratios.length - 1, Math.floor(ratios.length * 0.9))];
                const weight = Number(st.fontWeight) || 400;
                const big = renderedSize >= 24 || (renderedSize >= 18.66 && weight >= 700);
                const minimum = big ? 3 : 4.5;
                if (peak < minimum) {
                  const trunc = Math.floor(peak * 100) / 100;
                  issues.push({
                    rule: 'wcag_contrast_failure',
                    severity: 'error',
                    detail: `SVG text "${text.slice(0, 40)}" at ${trunc}:1 (minimum ${minimum}:1).`,
                  });
                }
              }
            }
          }
        }

        const totalTextNodes = htmlTextNodeCount + svgTextCount;
        if (totalTextNodes > 0) {
          if (maxFontPx * thumbScale < minHeadPx) {
            issues.push({
              rule: 'thumbnail_headline_too_small',
              severity: 'error',
              detail: `Largest text ${maxFontPx.toFixed(1)}px scales to ${(maxFontPx * thumbScale).toFixed(1)}px at 320px thumbnail (minimum ${minHeadPx}px).`,
            });
          }
          if (totalTextNodes >= 2 && minFontPx > 0 && Number.isFinite(minFontPx) && maxFontPx / minFontPx < 1.4) {
            issues.push({
              rule: 'weak_type_hierarchy',
              severity: 'warn',
              detail: `Headline-to-body ratio is ${(maxFontPx / minFontPx).toFixed(2)} (< 1.40).`,
            });
          }
        }

        let visibleGraphicCount = 0;
        const canvasArea = canvasW * canvasH;
        const elementsToCheck = root.matches && root.matches('svg')
          ? [root, ...root.querySelectorAll('svg, img, canvas, button, a')]
          : [...root.querySelectorAll('svg, img, canvas, button, a')];
        for (const el of elementsToCheck) {
          if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          if (effectiveOpacity(el) <= 0.05) continue;
          if (el.matches('img')) {
            const broken = el.complete && !el.naturalWidth && (el.currentSrc || el.hasAttribute('src') || el.srcset);
            if (broken) {
              issues.push({
                rule: 'broken_image',
                severity: 'error',
                detail: `Image failed to load: ${el.getAttribute('src') || el.getAttribute('alt') || 'img'}.`,
              });
              continue;
            }
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && el.naturalWidth > 0) visibleGraphicCount++;
            if (isDirectDecorative(el)) continue;
            const isLogo = el.hasAttribute('data-logo');
            if (!isLogo && rect.width * rect.height >= canvasArea * 0.85) continue;
            checkRectMargin(rect, isLogo ? 'Logo image' : 'Foreground image');
            continue;
          }
          if (el.matches('canvas')) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) visibleGraphicCount++;
            continue;
          }
          if (el.matches('svg')) {
            const hasShapes = el.querySelector('path,circle,ellipse,rect,polygon,polyline,line');
            const rect = el.getBoundingClientRect();
            if (hasShapes && rect.width > 0 && rect.height > 0) visibleGraphicCount++;
            if (isDirectDecorative(el) && !el.querySelector('text')) continue;
            if (rect.width * rect.height >= canvasArea * 0.85 && !el.hasAttribute('data-logo')) continue;
            if (!el.querySelector('text')) checkRectMargin(rect, 'SVG');
            continue;
          }
          if (isDirectDecorative(el) && !(el.innerText || '').trim()) continue;
          checkRectMargin(el.getBoundingClientRect(), el.localName.toUpperCase());
        }

        if (totalTextNodes === 0 && visibleGraphicCount === 0) {
          issues.push({
            rule: 'empty_poster',
            severity: 'error',
            detail: 'Poster renders zero visible text and zero visible graphics.',
          });
        }

        return {
          hasBody,
          scrollWidth: Math.round(scrollW),
          scrollHeight: Math.round(scrollH),
          htmlTextNodeCount,
          textNodeCount: totalTextNodes,
          svgTextCount,
          visibleGraphicCount,
          maxFontPx: totalTextNodes > 0 ? Number(maxFontPx.toFixed(2)) : null,
          minFontPx: Number.isFinite(minFontPx) ? Number(minFontPx.toFixed(2)) : null,
          visibleText: visibleTextBuffer,
          strokedTransparentSnippets,
          issues,
        };
      }, {
        canvasW: width,
        canvasH: height,
        marginInset: inset,
        thumbScale: scale,
        minHeadPx: minScaledHeadlinePx,
        minTextPx: minScaledTextPx,
        actualShot,
        noTextShot,
        svgBlackShot,
        svgWhiteShot,
      });

      for (const msg of runtimeErrors) {
        findings.push({ rule: 'browser_runtime_error', severity: 'error', detail: msg });
      }
      findings.push(...measurements.issues);

      if (measurements.hasBody && measurements.htmlTextNodeCount > 0) {
        const contrastNotes = await inspectPage(page, false, { auditOnly: true });
        const strokedSet = new Set(measurements.strokedTransparentSnippets || []);
        for (const note of contrastNotes) {
          if (note.rule === 'wcag_contrast_failure') {
            const skipStroke = [...strokedSet].some((sn) => sn && note.detail.startsWith(sn + ' at '));
            if (skipStroke) continue;
            // Avoid duplicating exact same text already reported by rendered contrast floor.
            const alreadyFlagged = findings.some((f) => f.rule === 'wcag_contrast_failure' && note.detail.startsWith(f.detail.match(/^"([^"]+)"/)?.[1] || '\0'));
            if (!alreadyFlagged) {
              findings.push({ rule: 'wcag_contrast_failure', severity: 'error', detail: note.detail });
            }
          } else if (note.rule === 'busy_heading') {
            findings.push({ rule: 'busy_heading', severity: 'warn', detail: note.detail });
          }
        }
      }

      const visibleNorm = normalizeText(measurements.visibleText);
      for (const req of requireText) {
        if (!containsRequiredFact(visibleNorm, req)) {
          findings.push({
            rule: 'missing_required_text',
            severity: 'error',
            detail: `Required verbatim fact not visible in rendered output: "${req}".`,
          });
        }
      }

      const copyRes = lintCopy(measurements.visibleText);
      for (const f of copyRes.findings) {
        findings.push({
          rule: f.rule,
          severity: f.severity,
          detail: `Copy check: ${f.match}`,
        });
      }
    }

    // For single-file HTML/SVG targets, bind every loaded local file:// asset into the receipt.
    if (localTarget && !isLocalDir) {
      const baseDir = path.dirname(localTarget);
      const assetMap = new Map();
      const addAsset = (absPath) => {
        if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) return;
        const resolved = path.resolve(absPath);
        if (assetMap.has(resolved)) return;
        assetMap.set(resolved, {
          path: toPosix(path.relative(baseDir, resolved)),
          sha256: sha256Buffer(fs.readFileSync(resolved)),
        });
      };
      addAsset(localTarget);
      for (const loadedUrl of loadedLocalUrls) {
        try {
          addAsset(fileURLToPath(loadedUrl));
        } catch {}
      }
      files = [...assetMap.values()].sort((a, b) => a.path.localeCompare(b.path));
    }
  } catch (err) {
    findings.push({
      rule: 'browser_launch_failed',
      severity: 'error',
      detail: `Playwright browser unavailable or render failed: ${err.message}`,
    });
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.filter((f) => f.severity === 'warn').length;
  const result = {
    kind: 'mira-print-receipt',
    ok: errors === 0,
    mode: 'html-print',
    target: localTarget || url,
    url,
    verifiedAt: new Date().toISOString(),
    dimensions: {
      width,
      height,
      bleed,
      safeMargin,
      inset,
      aspectRatio: Number((width / height).toFixed(4)),
    },
    thumbnail: {
      scale: Number(scale.toFixed(4)),
      maxFontPx: measurements?.maxFontPx ?? null,
      minFontPx: measurements?.minFontPx ?? null,
      scaledHeadlinePx: measurements?.maxFontPx ? Number((measurements.maxFontPx * scale).toFixed(2)) : null,
      scaledMinTextPx: measurements?.minFontPx ? Number((measurements.minFontPx * scale).toFixed(2)) : null,
    },
    files,
    requireText,
    findings,
    summary: { errors, warnings, filesChecked: files.length },
    receiptSha256: '',
  };
  result.receiptSha256 = computePrintReceiptSha256(result);
  return result;
}

/**
 * Unified medium-aware print/raster verifier.
 * Automatically merges director.overlay.mustCarryFacts when opts.jobPath is supplied.
 */
export async function verifyPrint(target, opts = {}) {
  if (!target || typeof target !== 'string') {
    throw new Error('Supply an HTML file, directory, URL, or raster image path.');
  }
  const mergedRequire = normalizeRequireList(opts.requireText);
  if (opts.jobPath && opts.fromJobFacts !== false) {
    const job = JSON.parse(fs.readFileSync(opts.jobPath, 'utf8').replace(/^\uFEFF/, ''));
    const facts = Array.isArray(job?.director?.overlay?.mustCarryFacts)
      ? job.director.overlay.mustCarryFacts
      : [];
    mergedRequire.push(...normalizeRequireList(facts));
  }
  const finalRequire = [...new Set(mergedRequire)];

  if (/^file:\/\//i.test(target)) {
    const localPath = fileURLToPath(target);
    if (RASTER_EXTS.has(path.extname(localPath).toLowerCase())) {
      return inspectRasterImage(localPath, { ...opts, requireText: finalRequire });
    }
  } else if (/^https?:\/\//i.test(target)) {
    const ext = path.extname(new URL(target).pathname).toLowerCase();
    if (RASTER_EXTS.has(ext)) {
      throw new Error(`Flat raster URL (${ext}) cannot be audited as HTML; download the image locally and pass its file path to verify-print.`);
    }
  } else {
    const ext = path.extname(path.resolve(target)).toLowerCase();
    if (RASTER_EXTS.has(ext)) {
      return inspectRasterImage(target, { ...opts, requireText: finalRequire });
    }
  }

  return verifyPrintHtml(target, { ...opts, requireText: finalRequire });
}

/**
 * Write a hash-bound print verification receipt to disk.
 */
export function writePrintReceipt(result, outPath) {
  if (!result || typeof result !== 'object') {
    throw new Error('writePrintReceipt requires a verification result object.');
  }
  const absOut = path.resolve(outPath);
  const receipt = { ...result, kind: 'mira-print-receipt' };
  if (receipt.files?.length && path.isAbsolute(receipt.target) && fs.existsSync(receipt.target) && fs.statSync(receipt.target).isDirectory()) {
    receipt.files = receipt.files.filter((f) => path.relative(absOut, path.resolve(receipt.target, f.path)) !== '');
    receipt.summary = { ...receipt.summary, filesChecked: receipt.files.length };
  }
  receipt.receiptSha256 = computePrintReceiptSha256(receipt);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');
  return { path: absOut, receiptSha256: receipt.receiptSha256 };
}

/**
 * Verify a tamper-evident mira-print-receipt against live files on disk.
 */
export function verifyPrintReceipt(receiptPath, expectedTarget) {
  const failures = [];
  const warnings = [];
  const checkedFiles = [];

  if (typeof receiptPath !== 'string' || !fs.existsSync(receiptPath)) {
    return {
      ok: false,
      failures: [`Print verification receipt not found: ${receiptPath || '(none)'}`],
      warnings,
      receipt: null,
      checkedFiles,
    };
  }

  let receipt;
  try {
    receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (err) {
    return {
      ok: false,
      failures: [`Invalid receipt JSON at ${receiptPath}: ${err.message}`],
      warnings,
      receipt: null,
      checkedFiles,
    };
  }

  if (!receipt || receipt.kind !== 'mira-print-receipt') {
    failures.push('Receipt is not a valid mira-print-receipt.');
    return { ok: false, failures, warnings, receipt, checkedFiles };
  }
  if (receipt.receiptSha256 !== computePrintReceiptSha256(receipt)) {
    failures.push('Receipt integrity check failed.');
  }
  if (receipt.ok !== true || !Array.isArray(receipt.findings) || receipt.findings.some((f) => f?.severity === 'error')) {
    failures.push('Receipt contains failed checks.');
  }
  if (receipt.mode === 'raster') {
    warnings.push('Flat raster receipt proves file integrity and pixel dimensions only; cold read required for text/contrast/margins.');
  }

  if (!Array.isArray(receipt.files) || !receipt.files.length || typeof receipt.target !== 'string' || !path.isAbsolute(receipt.target)) {
    failures.push('Receipt is missing a verified local target or file list.');
    return { ok: false, failures, warnings, receipt, checkedFiles };
  }

  if (!fs.existsSync(receipt.target)) {
    failures.push(`Original print verification target missing: ${receipt.target}`);
  } else {
    if (expectedTarget !== undefined && (typeof expectedTarget !== 'string' || !expectedTarget.trim() || path.resolve(expectedTarget) !== receipt.target)) {
      failures.push('Target path mismatch.');
    }
    const stat = fs.statSync(receipt.target);
    if (stat.isDirectory()) {
      const collected = collectSourceFiles(receipt.target);
      const entries = collected.entries.filter((e) => path.relative(receiptPath, e.absPath) !== '');
      const expected = new Map(receipt.files.map((f) => [f?.path, f?.sha256]));
      if (expected.size !== entries.length || expected.size !== receipt.files.length) {
        failures.push('Source file set changed.');
      }
      for (const { absPath, relPath } of entries) {
        const sha256 = sha256Buffer(fs.readFileSync(absPath));
        const matched = expected.get(relPath) === sha256;
        checkedFiles.push({ path: relPath, sha256, matched });
        if (!matched) failures.push(`New or changed file: ${relPath}`);
      }
    } else {
      const baseDir = path.dirname(receipt.target);
      const targetName = path.basename(receipt.target);
      if (!receipt.files.some((f) => f?.path === targetName)) {
        failures.push(`Target file "${targetName}" missing from receipt file list.`);
      }
      for (const entry of receipt.files) {
        if (!entry || typeof entry.path !== 'string' || !entry.path) {
          failures.push('Invalid file entry in print receipt.');
          continue;
        }
        const absPath = path.resolve(baseDir, entry.path);
        if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
          checkedFiles.push({ path: entry.path, sha256: null, matched: false });
          failures.push(`Missing linked asset or target file: ${entry.path}`);
          continue;
        }
        const sha256 = sha256Buffer(fs.readFileSync(absPath));
        const matched = entry.sha256 === sha256;
        checkedFiles.push({ path: entry.path, sha256, matched });
        if (!matched) failures.push(`New or changed file: ${entry.path}`);
      }
    }
  }

  return { ok: failures.length === 0, failures, warnings, receipt, checkedFiles };
}
