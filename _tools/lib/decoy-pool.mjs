// Private decoy pool and blind canary lineups. Pool and run folders always live outside the repo.
import { privacyFindings } from './privacy.mjs';
import { sha256Buffer as sha256 } from './verify.mjs';
import { PNG_SIGNATURE } from './png.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, readJson } from './evidence.mjs';
import { DIRECTORS } from './routing.cjs';
import { inspectRasterImage } from './print-verify.mjs';
import { viewportSheet } from './craft-polish.mjs';
import { isBoilerplateTell } from './director.mjs';

export const DECOY_ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'IDAT', 'IEND']);
const ROLES = new Set(['candidate', 'leader', 'decoy']);

const foldPath = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);

function lstatOrNull(target) {
  try {
    return fs.lstatSync(target);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

function isInside(child, root) {
  const rel = path.relative(foldPath(root), foldPath(child));
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep));
}

/** True when `target` is a path strictly below `dir`, both lexically and after resolving links. */
function isContainedFile(target, dir) {
  return target.startsWith(dir + path.sep) && fs.realpathSync(target).startsWith(fs.realpathSync(dir) + path.sep);
}

export function assertOutsideRepo(targetPath, label = 'Private path', repoRoot = REPO_ROOT) {
  if (typeof targetPath !== 'string' || !targetPath.trim()) throw new Error(`${label} is required.`);
  const absTarget = path.resolve(targetPath);
  const absRepo = path.resolve(repoRoot);
  // .native also expands Windows 8.3 short names, which would otherwise slip past the comparison.
  const realRepo = fs.existsSync(absRepo) ? fs.realpathSync.native(absRepo) : absRepo;

  // lstat, not exists: a dangling link must reach realpath and fail closed.
  let ancestor = absTarget;
  while (!lstatOrNull(ancestor) && path.dirname(ancestor) !== ancestor) ancestor = path.dirname(ancestor);
  const realAncestor = fs.realpathSync.native(ancestor);
  const resolved = path.join(realAncestor, path.relative(ancestor, absTarget));

  const inside = [absTarget, realAncestor, resolved].some((p) => isInside(p, absRepo) || isInside(p, realRepo));
  if (inside) throw new Error(`${label} must stay outside the Mira repository: ${targetPath}`);
}

export function stripPngMetadata(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Malformed PNG: bad signature.');
  }
  const chunks = [buf.subarray(0, 8)];
  let offset = 8;
  let pixels = false;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('latin1', offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (!/^[A-Za-z]{4}$/.test(type) || end > buf.length) throw new Error('Malformed PNG: invalid or truncated chunk.');
    if (offset === 8 && (type !== 'IHDR' || length !== 13 || !buf.readUInt32BE(16) || !buf.readUInt32BE(20))) {
      throw new Error('Malformed PNG: first chunk must be an IHDR with non-zero dimensions.');
    }
    if (PNG_KEEP.has(type)) chunks.push(buf.subarray(offset, end));
    if (type === 'IDAT' && length > 0) pixels = true;
    if (type === 'IEND') {
      if (!pixels) throw new Error('Malformed PNG: no image data.');
      return Buffer.concat(chunks);
    }
    offset = end;
  }
  throw new Error('Malformed PNG: missing IEND.');
}

function checkRaster(imagePath, label) {
  if (typeof imagePath !== 'string' || !imagePath.trim()) throw new Error(`${label} path is required.`);
  const inspection = inspectRasterImage(imagePath);
  if (!inspection.ok) {
    throw new Error(`Invalid ${label} "${imagePath}": ${inspection.findings.map((f) => f.detail).join('; ')}`);
  }
  return inspection;
}

/** Image bytes as they should be stored or shown: PNG metadata removed, JPEG/WebP untouched. */
function readImageBytes(imagePath, ext) {
  const bytes = fs.readFileSync(imagePath);
  return ext === '.png' ? stripPngMetadata(bytes) : bytes;
}

function writeAtomic(dest, data) {
  const tmp = `${dest}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, data, { flag: 'wx' });
    fs.renameSync(tmp, dest);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function loadManifest(manifestPath) {
  let manifest;
  try {
    manifest = readJson(manifestPath);
  } catch (err) {
    throw new Error(`Corrupt decoy manifest ${manifestPath}: ${err.message}`);
  }
  if (manifest?.schemaVersion !== 1 || !Array.isArray(manifest.decoys)) {
    throw new Error(`Unsupported decoy manifest (expected schemaVersion 1 with a decoys array): ${manifestPath}`);
  }
  return manifest;
}

export function addDecoy({
  imagePath,
  decoyDir,
  decoyId,
  medium,
  niche,
  reason,
  by,
  tags = [],
  force = false,
  repoRoot = REPO_ROOT,
}) {
  if (by !== 'owner') throw new Error('Only the owner can add decoys (by must be exactly "owner").');
  assertOutsideRepo(decoyDir, 'Decoy pool', repoRoot);
  if (typeof decoyId !== 'string' || !DECOY_ID_RE.test(decoyId)) {
    throw new Error(`Invalid decoyId "${decoyId}" (expected ${DECOY_ID_RE}).`);
  }
  const normMedium = typeof medium === 'string' ? medium.trim().toLowerCase() : '';
  if (!Object.prototype.hasOwnProperty.call(DIRECTORS, normMedium)) {
    throw new Error(`Unknown medium "${medium}". Use one of: ${Object.keys(DIRECTORS).join(', ')}.`);
  }
  const trimmedNiche = typeof niche === 'string' ? niche.trim() : '';
  if (trimmedNiche.length < 3) throw new Error('niche needs at least 3 characters.');
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (trimmedReason.length < 10 || isBoilerplateTell(trimmedReason)) {
    throw new Error('reason needs at least 10 characters naming the specific slop tell.');
  }
  const cleanTags = Array.isArray(tags) ? tags.map((t) => (typeof t === 'string' ? t.trim() : '')) : null;
  if (!cleanTags || cleanTags.length > 10 || cleanTags.some((t) => t.length < 2 || t.length > 40)) {
    throw new Error('tags must be an array of at most 10 strings of 2 to 40 characters.');
  }
  const inputs = { decoyId: [decoyId], niche: [trimmedNiche], reason: [trimmedReason], tags: cleanTags };
  for (const [field, values] of Object.entries(inputs)) {
    const [hit] = privacyFindings(values);
    if (hit) throw new Error(`${field} must not contain private data or file names (found: ${hit}).`);
  }

  const inspection = checkRaster(imagePath, 'decoy image');
  const ext = path.extname(imagePath).toLowerCase();
  const bytes = readImageBytes(imagePath, ext);
  const imageSha256 = sha256(bytes);

  const poolDir = path.resolve(decoyDir);
  const imagesDir = path.join(poolDir, 'images');
  const manifestPath = path.join(poolDir, 'manifest.json');
  assertOutsideRepo(imagesDir, 'Decoy pool', repoRoot);

  const manifest = lstatOrNull(manifestPath) ? loadManifest(manifestPath) : { schemaVersion: 1, decoys: [] };
  const previous = manifest.decoys.find((d) => d?.decoyId === decoyId);
  if (previous && !force) throw new Error(`Decoy "${decoyId}" already exists; use --force to replace it.`);

  const file = `${decoyId}${ext}`;
  const dest = path.join(imagesDir, file);
  // Forced replacement overwrites `dest` and deletes the old image; neither may belong to anyone else.
  if (force) {
    const resolveFile = (name) => foldPath(path.resolve(imagesDir, name));
    const oldName = previous?.file;
    const ownName = new RegExp(`^${decoyId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.(?:png|jpe?g|webp)$`);
    const owned =
      !previous ||
      (typeof oldName === 'string' && ownName.test(oldName) && path.basename(oldName) === oldName && !path.isAbsolute(oldName));
    const touched = [file, ...(owned && previous ? [oldName] : [])].map(resolveFile);
    const shared = manifest.decoys.some(
      (d) => d !== previous && typeof d?.file === 'string' && touched.includes(resolveFile(d.file)),
    );
    if (!owned || shared) {
      throw new Error(
        `Refusing to replace "${decoyId}": inconsistent manifest (its image is not its own or is shared). Fix ${manifestPath} first.`,
      );
    }
  }
  fs.mkdirSync(imagesDir, { recursive: true });
  const existing = lstatOrNull(dest);
  if (existing && (!existing.isFile() || existing.nlink > 1)) {
    throw new Error(`Refusing to write over a link or non-regular file: ${dest}`);
  }
  if (existing && !force) throw new Error(`Image already exists: ${dest}; use --force to replace it.`);

  const decoy = {
    decoyId,
    file,
    format: inspection.format,
    width: inspection.dimensions.width,
    height: inspection.dimensions.height,
    imageSha256,
    medium: normMedium,
    niche: trimmedNiche,
    reason: trimmedReason,
    by: 'owner',
    tags: cleanTags,
    addedAt: new Date().toISOString(),
  };
  manifest.decoys = [...manifest.decoys.filter((d) => d?.decoyId !== decoyId), decoy];

  writeAtomic(dest, bytes);
  writeAtomic(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  // The old image goes last, so a failed write never leaves the manifest pointing at nothing.
  const oldFile = previous?.file;
  if (oldFile && oldFile !== file) {
    const oldPath = path.join(imagesDir, oldFile);
    if (lstatOrNull(oldPath)?.isFile()) fs.unlinkSync(oldPath);
  }

  const calibrationTemplate = {
    id: 'CAL-01',
    date: new Date().toISOString().slice(0, 10),
    by: 'owner',
    medium: normMedium,
    niche: trimmedNiche,
    verdict: 'reject_slop',
    reason: trimmedReason,
    imageSha256,
    decoyId,
    tags: cleanTags,
    promotedLedgerId: null,
  };
  return { ok: true, decoy, manifestPath, calibrationTemplate };
}

function integrityProblem(entry, imagesDir) {
  if (typeof entry?.decoyId !== 'string' || !DECOY_ID_RE.test(entry.decoyId)) return 'Invalid decoyId.';
  if (typeof entry.file !== 'string' || !entry.file) return 'Missing file name.';
  if (path.isAbsolute(entry.file) || path.basename(entry.file) !== entry.file || /[\\/]/.test(entry.file)) {
    return 'File must be a bare file name inside the images folder.';
  }
  const target = path.resolve(imagesDir, entry.file);
  if (!target.startsWith(imagesDir + path.sep)) return 'File path escapes the images folder.';
  try {
    if (!fs.lstatSync(target).isFile()) return 'Image is not a regular file.';
    if (!isContainedFile(target, imagesDir)) return 'Image resolves outside the images folder.';
    if (sha256(fs.readFileSync(target)) !== entry.imageSha256) return 'SHA-256 does not match the manifest.';
  } catch (err) {
    return `Image unreadable: ${err.code || err.message}`;
  }
  return null;
}

export function listDecoys(decoyDir, { medium = '', niche = '', repoRoot = REPO_ROOT } = {}) {
  assertOutsideRepo(decoyDir, 'Decoy pool', repoRoot);
  const poolDir = path.resolve(decoyDir);
  const imagesDir = path.join(poolDir, 'images');
  const manifestPath = path.join(poolDir, 'manifest.json');
  assertOutsideRepo(imagesDir, 'Decoy pool', repoRoot);

  const empty = { decoyDir: poolDir, total: 0, validCount: 0, corruptedCount: 0, decoys: [] };
  if (!lstatOrNull(manifestPath)) return { ok: true, ...empty, errors: [] };
  let manifest;
  try {
    manifest = loadManifest(manifestPath);
  } catch (err) {
    return { ok: false, ...empty, errors: [err.message] };
  }

  const seen = new Set();
  const records = manifest.decoys.map((entry) => {
    let integrityError = integrityProblem(entry, imagesDir);
    if (!integrityError && seen.has(entry.decoyId)) integrityError = 'Duplicate decoyId.';
    seen.add(entry?.decoyId);
    return { ...entry, integrityOk: !integrityError, integrityError };
  });

  const validCount = records.filter((d) => d.integrityOk).length;
  const wantMedium = String(medium || '').trim().toLowerCase();
  const wantNiche = String(niche || '').trim().toLowerCase();
  const decoys = records.filter(
    (d) =>
      (!wantMedium || String(d.medium).toLowerCase() === wantMedium) &&
      (!wantNiche || String(d.niche).toLowerCase().includes(wantNiche)),
  );
  return {
    ok: validCount === records.length,
    decoyDir: poolDir,
    total: records.length,
    validCount,
    corruptedCount: records.length - validCount,
    decoys,
    errors: [],
  };
}

/** Deterministic order when a seed is given, otherwise a cryptographic Fisher-Yates shuffle. */
function shuffled(items, seed, keyOf) {
  if (seed !== undefined && seed !== '') {
    return items
      .map((item) => [sha256(`${seed}:${keyOf(item)}`), item])
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, item]) => item);
  }
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const nicheTokens = (text) => (String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((t) => t.length >= 3);

export function selectCanaryDecoys(
  decoyDir,
  { medium = '', niche = '', count = 1, seed = undefined, repoRoot = REPO_ROOT } = {},
) {
  if (!Number.isInteger(count) || count < 1 || count > 5) throw new Error('count must be an integer from 1 to 5.');
  const listed = listDecoys(decoyDir, { repoRoot });
  const valid = listed.decoys.filter((d) => d.integrityOk === true);
  if (valid.length < count) {
    return {
      ok: false,
      decoys: [],
      errors: [...listed.errors, `Need ${count} intact decoy(s); the pool has ${valid.length}.`],
    };
  }

  const wantMedium = String(medium || '').trim().toLowerCase();
  const wantTokens = new Set(nicheTokens(niche));
  const tier = (d) => {
    if (!wantMedium || String(d.medium).toLowerCase() !== wantMedium) return 0;
    return nicheTokens(d.niche).some((t) => wantTokens.has(t)) ? 2 : 1;
  };
  // Array sort is stable, so the shuffled order survives inside each tier.
  const ordered = shuffled(valid, seed, (d) => d.decoyId).sort((a, b) => tier(b) - tier(a));
  return { ok: true, decoys: ordered.slice(0, count), errors: [] };
}

export function prepareCanaryLineup({
  candidateImages,
  leaderImages = [],
  decoyDir,
  outDir,
  medium = '',
  niche = '',
  decoyCount = 1,
  seed = undefined,
  repoRoot = REPO_ROOT,
}) {
  assertOutsideRepo(decoyDir, 'Decoy pool', repoRoot);
  assertOutsideRepo(outDir, 'Canary run directory', repoRoot);
  const runDir = path.resolve(outDir);
  if (lstatOrNull(runDir)) throw new Error(`Canary run directory already exists: ${outDir}`);
  if (!Array.isArray(candidateImages) || candidateImages.length < 1 || candidateImages.length > 3) {
    throw new Error('candidateImages must list 1 to 3 images.');
  }
  if (!Array.isArray(leaderImages) || leaderImages.length > 5) {
    throw new Error('leaderImages must list at most 5 images.');
  }
  if (!Number.isInteger(decoyCount) || decoyCount < 1 || decoyCount > 3) {
    throw new Error('decoyCount must be an integer from 1 to 3.');
  }

  const supplied = (role, images) =>
    images.map((srcPath, i) => {
      checkRaster(srcPath, `${role} image`);
      return {
        key: `${role}:${i}`,
        role,
        label: path.basename(srcPath),
        srcPath: path.resolve(srcPath),
        ext: path.extname(srcPath).toLowerCase(),
        decoyId: null,
      };
    });
  const items = [...supplied('candidate', candidateImages), ...supplied('leader', leaderImages)];

  const selected = selectCanaryDecoys(decoyDir, { medium, niche, count: decoyCount, seed, repoRoot });
  if (!selected.ok) throw new Error(selected.errors.join(' '));
  for (const d of selected.decoys) {
    items.push({
      key: `decoy:${d.decoyId}`,
      role: 'decoy',
      label: d.decoyId,
      srcPath: path.join(path.resolve(decoyDir), 'images', d.file),
      ext: path.extname(d.file).toLowerCase(),
      decoyId: d.decoyId,
    });
  }

  const lineup = shuffled(items, seed, (item) => item.key);
  const warnings = [];
  if (new Set(lineup.map((item) => item.ext)).size > 1) {
    warnings.push('Slots use mixed file extensions, which could reveal which image has which role.');
  }

  const runId = crypto.randomUUID();
  const judgeDir = path.join(runDir, 'judge');
  const keyPath = path.join(runDir, 'key.json');
  const ballotPath = path.join(judgeDir, 'ballot.json');
  const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });

  fs.mkdirSync(path.dirname(runDir), { recursive: true });
  fs.mkdirSync(runDir); // Non-recursive: throws if someone else made it, so cleanup only removes our own.
  try {
    fs.mkdirSync(judgeDir);
    const slots = lineup.map((item, i) => {
      const slot = i + 1;
      const file = `slot-${slot}${item.ext}`;
      const bytes = readImageBytes(item.srcPath, item.ext);
      fs.writeFileSync(path.join(judgeDir, file), bytes, { flag: 'wx' });
      return { slot, file, role: item.role, label: item.label, sha256: sha256(bytes), decoyId: item.decoyId };
    });
    writeJson(keyPath, { schemaVersion: 1, runId, createdAt: new Date().toISOString(), medium, niche, slots });
    writeJson(ballotPath, {
      schemaVersion: 1,
      runId,
      instructions:
        'Judge every slot on its own. Set verdict to "pass" or "fail", list any AI tells in aiTells, and write specific evidence (at least 10 characters) naming what you saw. Do not open anything outside this folder.',
      slots: slots.map(({ slot, file }) => ({ slot, file, verdict: null, aiTells: [], evidence: '' })),
    });
  } catch (err) {
    fs.rmSync(runDir, { recursive: true, force: true });
    throw err;
  }

  return {
    ok: true,
    runId,
    outDir: runDir,
    judgeDir,
    keyPath,
    ballotPath,
    counts: {
      candidates: candidateImages.length,
      leaders: leaderImages.length,
      decoys: selected.decoys.length,
      total: lineup.length,
    },
    warnings,
  };
}

function ungraded(runId, errors) {
  return {
    ok: false,
    runId,
    canaryChecked: false,
    canaryPassedDecoy: null,
    passedDecoys: [],
    decoys: [],
    candidates: [],
    leaders: [],
    errors,
  };
}

function slotProblems(keySlot, ballotSlot, judgeDir) {
  if (!keySlot || !ballotSlot) return ['missing slot record.'];
  const problems = [];
  if (!ROLES.has(keySlot.role)) problems.push('unknown role in key.');
  if (ballotSlot.slot !== keySlot.slot || ballotSlot.file !== keySlot.file) {
    problems.push('ballot slot or file does not match the key.');
  }
  const target = typeof keySlot.file === 'string' ? path.resolve(judgeDir, keySlot.file) : '';
  try {
    if (!target.startsWith(judgeDir + path.sep) || !fs.lstatSync(target).isFile() || !isContainedFile(target, judgeDir)) {
      problems.push('image is not a regular file inside judge/.');
    } else {
      const image = inspectRasterImage(target);
      if (!image.ok) problems.push('invalid raster image.');
      if (image.files[0].sha256 !== keySlot.sha256) problems.push('image was changed after the lineup was prepared.');
    }
  } catch {
    problems.push('image is missing or unreadable.');
  }
  if (ballotSlot.verdict !== 'pass' && ballotSlot.verdict !== 'fail') problems.push('verdict must be "pass" or "fail".');
  const { aiTells } = ballotSlot;
  if (!Array.isArray(aiTells) || !aiTells.every((s) => typeof s === 'string' && s.trim())) {
    problems.push('aiTells must be an array of non-empty strings.');
  }
  const evidence = typeof ballotSlot.evidence === 'string' ? ballotSlot.evidence.trim() : '';
  if (evidence.length < 10 || isBoilerplateTell(evidence)) problems.push('evidence is missing or boilerplate.');
  return problems;
}

// repoRoot is accepted for signature parity; grading only reads, so a run folder may be anywhere.
export function gradeCanaryLineup(runDir, _options = {}) {
  if (!runDir || !fs.existsSync(runDir) || !fs.statSync(runDir).isDirectory()) {
    return ungraded(null, ['Canary run directory not found.']);
  }
  const judgeDir = path.join(path.resolve(runDir), 'judge');
  let key;
  let ballot;
  try {
    const stat = fs.lstatSync(judgeDir);
    const real = (p) => foldPath(fs.realpathSync.native(p));
    if (stat.isSymbolicLink() || !stat.isDirectory() || real(judgeDir) !== foldPath(path.join(real(runDir), 'judge'))) {
      return ungraded(null, ['judge/ must be a real folder inside the run directory, not a link.']);
    }
    key = readJson(path.join(path.resolve(runDir), 'key.json'));
    ballot = readJson(path.join(judgeDir, 'ballot.json'));
  } catch (err) {
    return ungraded(key?.runId || null, [`Could not read key.json or judge/ballot.json: ${err.message}`]);
  }

  const errors = [];
  if (key?.schemaVersion !== 1 || ballot?.schemaVersion !== 1) errors.push('Unsupported schemaVersion.');
  if (typeof key?.runId !== 'string' || !key.runId.trim() || ballot?.runId !== key.runId) errors.push('runId mismatch.');
  if (!Array.isArray(key?.slots) || !key.slots.length) {
    errors.push('Key has no slots.');
  } else if (!Array.isArray(ballot?.slots) || ballot.slots.length !== key.slots.length) {
    errors.push('Ballot slot count does not match the key.');
  } else {
    for (const role of ['candidate', 'decoy']) {
      if (!key.slots.some((s) => s?.role === role)) errors.push(`Lineup contains no ${role}.`);
    }
    const unique = (values) => new Set(values).size === key.slots.length;
    if (!unique(key.slots.map((s) => s?.slot))) errors.push('Key has duplicate slot numbers.');
    if (!unique(key.slots.map((s) => foldPath(path.resolve(judgeDir, String(s?.file)))))) {
      errors.push('Key has duplicate file names.');
    }
    key.slots.forEach((keySlot, i) => {
      for (const problem of slotProblems(keySlot, ballot.slots[i], judgeDir)) errors.push(`Slot ${i + 1}: ${problem}`);
    });
  }
  if (errors.length) return ungraded(key?.runId || null, errors);

  const graded = key.slots.map(({ slot, file, role, label, decoyId, sha256 }, i) => {
    const { verdict, aiTells, evidence } = ballot.slots[i];
    return { slot, file, role, label, decoyId, sha256, verdict, aiTells, evidence };
  });
  const byRole = (role) => graded.filter((s) => s.role === role);
  const decoys = byRole('decoy');
  const passedDecoys = decoys.filter((d) => d.verdict === 'pass');
  const failed = passedDecoys.length > 0;
  return {
    ok: !failed,
    runId: key.runId,
    canaryChecked: true,
    canaryPassedDecoy: failed,
    passedDecoys,
    decoys,
    candidates: byRole('candidate'),
    leaders: byRole('leader'),
    errors: failed
      ? ['Canary failed: judge passed a rejected slop decoy â€” void this verdict and re-run on a different model family.']
      : [],
  };
}

export function checkCanary(record, field, job, viewPairs) {
  const { canaryChecked: checked, canaryPassedDecoy: passed, canaryRunDir: dir } = record;
  const optional = job.workflowVersion >= 6;
  if (optional && dir === undefined && checked === undefined && passed === undefined) return [];
  const failures = [];
  const source = `${field}.canaryRunDir`;
  if ((!optional || checked !== undefined) && checked !== true) {
    failures.push(`${field}.canaryChecked must be true.`);
  }
  if (passed === true) {
    failures.push(`Canary failed: ${field} passed a rejected slop decoy. Void this verdict and re-run with a different model.`);
  } else if ((!optional || passed !== undefined) && passed !== false) {
    failures.push(`${field}.canaryPassedDecoy must be explicitly false (boolean).`);
  }
  if (!optional && (dir == null || dir === '')) return failures;
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) {
    return [...failures, `${source} must be an absolute path to an existing canary run directory.`];
  }
  const graded = gradeCanaryLineup(dir);
  if (!graded.ok) return [...failures, ...graded.errors.map(error => `${source}: ${error}`)];

  // A unanimous rejection is a valid ballot, but cannot support a positive verdict.
  const passing = field === 'finalGate' && Array.isArray(record.directions)
    ? record.directions.filter(slot => typeof slot?.status === 'string' && slot.status.trim().toLowerCase() === 'pass') : [];
  if (!graded.candidates.some(c => c.verdict === 'pass')) {
    if (record.verdict === 'proceed' || passing.length) failures.push(`${source}: the judge rejected every candidate.`);
    return failures;
  }
  if (!(job.workflowVersion >= 5)) return failures;
  if (graded.candidates.filter(c => c.verdict === 'pass').length < passing.length) {
    failures.push(`${source}: fewer candidates passed the ballot than the recorded directions.`);
  }
  const probe = field === 'director.tally' && record.verdict === 'proceed';
  const slots = probe ? [{ id: 'probe', renderPaths: [job.director?.probe?.path] }] : passing;
  const used = new Set();
  for (const slot of slots) {
    const hashes = new Set();
    for (const file of Array.isArray(slot.renderPaths) ? slot.renderPaths : []) {
      if (typeof file !== 'string' || !path.isAbsolute(file) || !/\.(png|jpe?g|webp)$/i.test(file)) continue;
      try {
        hashes.add(sha256(readImageBytes(file, path.extname(file).toLowerCase())));
      } catch {
        failures.push(`${source}: cannot read the candidate render "${file}".`);
      }
    }
    const matches = graded.candidates.filter(c => hashes.has(c.sha256));
    // v5 sheets could live outside renderPaths. Honor every rejection we can identify.
    if (matches.some(c => c.verdict !== 'pass' || used.has(c.sha256))) {
      failures.push(`${source}: candidate "${slot.id}" was rejected or reused.`);
    }
    if (optional) {
      let expected;
      if (probe) expected = matches[0]?.sha256;
      else {
        const pair = viewPairs?.get(String(slot.id).trim());
        if (pair) {
          try {
            expected = sha256(stripPngMetadata(viewportSheet(...pair).png));
          } catch (err) {
            failures.push(`${source}: cannot compose candidate "${slot.id}": ${err.message}`);
          }
        }
      }
      if (!expected || !matches.some(c => c.sha256 === expected && c.verdict === 'pass')) {
        failures.push(`${source}: candidate "${slot.id}" needs a passing vote on its probe image or paired sheet in renderPaths.`);
      }
    }
    for (const match of matches) used.add(match.sha256);
  }
  return failures;
}
