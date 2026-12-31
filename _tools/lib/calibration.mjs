/**
 * Owner calibration records and reviewer agreement by model family.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, readJson } from './evidence.mjs';
import { DIRECTORS } from './routing.cjs';
import { canonicalModelFamily, isBoilerplateTell } from './director.mjs';
import { LEDGER_PATH } from './learning-loop.mjs';

export const CALIBRATION_PATH = path.join(REPO_ROOT, '05_learning', 'calibration.json');
export const CALIBRATION_VERDICTS = ['pick', 'blend', 'reject_slop', 'reject_other'];
export const REVIEWER_VERDICTS = ['pass', 'fail', 'drop', 'restart_probe'];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_DATE_YEAR = 2020;
const MAX_DATE_YEAR = 2100;
const INVISIBLE_RE = /[\u200B\u200C\u200D\uFEFF]/g;
const LOCK_TIMEOUT_MS = 10000;

// Street addresses: "<number> <1-3 words> <street type>". Words that are plain English connectors
// ("3 columns all the way down", "3 lanes down the road") never count as part of an address.
const ADDRESS_STOP_WORDS = ['the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'and', 'or', 'for', 'all', 'down', 'up', 'out',
  'is', 'are', 'was', 'with', 'by', 'from', 'that', 'this', 'it', 'as', 'but', 'not', 'no', 'way'];
const ADDRESS_STOP = ADDRESS_STOP_WORDS.flatMap(w => [w, w[0].toUpperCase() + w.slice(1), w.toUpperCase()]).join('|');
const ADDRESS_MIDDLE = `(?:(?!(?:${ADDRESS_STOP})\\b)[A-Za-z0-9'.-]+\\s+){1,3}`;
// Unambiguous street types match in any case; verbs and nouns that double as street types
// (drive, lane, court, way) and abbreviations only match capitalised or upper-case.
const STREET_ANY_CASE = new RegExp(`\\b\\d{1,5}\\s+${ADDRESS_MIDDLE}(?:street|avenue|road|boulevard|crescent)\\b`, 'i');
const STREET_CAPITALISED = new RegExp(
  `\\b\\d{1,5}\\s+${ADDRESS_MIDDLE}(?:(?:Drive|DRIVE|Lane|LANE|Court|COURT|St|ST|Ave|AVE|Rd|RD|Blvd|BLVD|Dr|DR|Ln|LN|Ct|CT)\\b` +
  `|(?:Way|WAY)(?=\\s*(?:$|[,.;:)\\]"'])))`);

const PRIVACY_PATTERNS = [
  ['Windows user path', /[A-Za-z]:[\\/]+Users[\\/]/i],
  ['POSIX home path', /(?:^|[^A-Za-z0-9_])(?:\/users\/|\/home\/)[A-Za-z0-9._-]+/i],
  ['POSIX root or mount path', /(?:^|[^A-Za-z0-9_])(?:\/root\/|\/mnt\/[a-z0-9_-]+\/|\/[a-z]\/users\/|~[\\/])/i],
  ['home variable', /%(?:USERPROFILE|APPDATA|LOCALAPPDATA|HOMEPATH|HOMEDRIVE)%|\$\{?HOME\}?(?![A-Za-z0-9_])|\$env:USERPROFILE/i],
  ['Windows drive path', /\b[A-Za-z]:[\\/]+[^\s"'`]+/],
  ['network share path', /(?:^|[\s"'`(=])(?:\\\\|\/\/)[^\s\\/]+[\\/][^\s"'`]+/],
  ['file URI', /file:\/\//i],
  ['data URI', /data:image\//i],
  ['email address', /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/],
  ['phone number', /(?<![A-Za-z0-9])(?:\+?1[-.\s]?)?\(?[2-9]\d{2}\)?[-.\s]?[2-9]\d{2}[-.\s]?\d{4}(?![A-Za-z0-9])/],
  ['phone number', /(?<![A-Za-z0-9])\+\d{1,3}[-.\s]?\(?\d{1,4}\)?(?:[-.\s]?\d{2,4}){2,4}(?!\d)/],
  ['street address', STREET_ANY_CASE],
  ['street address', STREET_CAPITALISED],
  ['parent traversal', /(?:^|[^A-Za-z0-9_])(?:\.|%2e){2}(?:[\\/]|%2f|%5c)/i],
  ['image file reference', /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|tiff?|heic|heif)\b/i],
];

function checkPrivacy(text, prefix, errors, strings = []) {
  // Decode once so a JSON newline after "A:" isn't mistaken for a drive path.
  const decoded = text.replace(/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/g, escape => JSON.parse(`"${escape}"`));
  const reported = new Set();
  for (const [label, re] of PRIVACY_PATTERNS) {
    if (reported.has(label)) continue;
    if (re.test(decoded) || strings.some(value => re.test(value))) {
      reported.add(label);
      errors.push(`${prefix}: Privacy leak (${label})`);
    }
  }
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) return false;
  const year = Number(value.slice(0, 4));
  return year >= MIN_DATE_YEAR && year <= MAX_DATE_YEAR;
}

function trimmedString(value, min, max = Infinity) {
  if (typeof value !== 'string' || value !== value.trim() || value.length > max) return false;
  // Zero-width characters are not content: an invisible-only string is empty.
  return value.replace(INVISIBLE_RE, '').trim().length >= min;
}

function validNicheFile(file, repoRoot) {
  if (typeof file !== 'string' || !/^directors\/niches\/[a-z0-9][a-z0-9-]{2,48}\.md$/.test(file)) return false;
  try {
    const target = fs.realpathSync(path.resolve(repoRoot, file));
    const relative = path.relative(fs.realpathSync(repoRoot), target);
    return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
      && fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

export function loadCalibration(calibrationPath = CALIBRATION_PATH) {
  return readJson(calibrationPath);
}

export function validateCalibrationEntry(entry, { repoRoot = REPO_ROOT, ledgerPath = LEDGER_PATH, prefix = 'entry' } = {}) {
  const errors = [];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(entry))) {
    return [`${prefix}: entry must be a plain JSON object`];
  }
  if (typeof entry.toJSON === 'function') return [`${prefix}: entry must not define toJSON`];

  if (typeof entry.id !== 'string' || !/^CAL-\d{2,}$/.test(entry.id)) errors.push(`${prefix}: invalid id (expected CAL-XX)`);
  if (!isValidIsoDate(entry.date)) errors.push(`${prefix}: invalid date (expected YYYY-MM-DD)`);
  if (entry.by !== 'owner') errors.push(`${prefix}: by must be exactly "owner"`);
  if (typeof entry.medium !== 'string' || !Object.hasOwn(DIRECTORS, entry.medium)) errors.push(`${prefix}: invalid medium`);
  if (!trimmedString(entry.niche, 3)) errors.push(`${prefix}: niche must be a trimmed string of at least 3 characters`);
  if (!CALIBRATION_VERDICTS.includes(entry.verdict)) errors.push(`${prefix}: invalid verdict`);
  if (!trimmedString(entry.reason, 10) || isBoilerplateTell(entry.reason)) {
    errors.push(`${prefix}: reason must be concrete, non-boilerplate text of at least 10 characters`);
  }
  if (entry.directionId != null && !trimmedString(entry.directionId, 1)) {
    errors.push(`${prefix}: directionId must be a non-empty trimmed string`);
  }

  for (const role of ['judge', 'director']) {
    const family = entry[`${role}ModelFamily`];
    const verdict = entry[`${role}Verdict`];
    if (family == null && verdict == null) continue;
    if (family == null || verdict == null) {
      errors.push(`${prefix}: ${role}ModelFamily and ${role}Verdict must be paired`);
      continue;
    }
    if (typeof family !== 'string' || family.trim().length < 2 || !canonicalModelFamily(family)) {
      errors.push(`${prefix}: invalid ${role}ModelFamily`);
    }
    if (!REVIEWER_VERDICTS.includes(verdict)) errors.push(`${prefix}: invalid ${role}Verdict`);
  }

  if (entry.verdict === 'reject_slop' && entry.imageSha256 == null) {
    errors.push(`${prefix}: imageSha256 is required for reject_slop`);
  } else if (entry.imageSha256 != null && (typeof entry.imageSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.imageSha256))) {
    errors.push(`${prefix}: imageSha256 must be 64 lowercase hex characters`);
  }
  if (entry.decoyId != null && (typeof entry.decoyId !== 'string' || !/^[a-z0-9][a-z0-9._-]{2,63}$/.test(entry.decoyId))) {
    errors.push(`${prefix}: invalid decoyId`);
  }
  if (entry.tags != null && (!Array.isArray(entry.tags) || entry.tags.length > 10 ||
      !Array.from({ length: entry.tags.length }, (_, i) => i in entry.tags && trimmedString(entry.tags[i], 2, 40)).every(Boolean))) {
    errors.push(`${prefix}: tags must be an array of up to 10 trimmed strings (2-40 characters each)`);
  }

  if (entry.promotedLedgerId != null) {
    if (typeof entry.promotedLedgerId !== 'string' || !/^L-\d{2,}$/.test(entry.promotedLedgerId)) {
      errors.push(`${prefix}: invalid promotedLedgerId`);
    } else {
      try {
        const ledger = readJson(ledgerPath);
        if (!Array.isArray(ledger?.entries) || !ledger.entries.some(e => e?.id === entry.promotedLedgerId)) {
          errors.push(`${prefix}: promotedLedgerId not found in ledger`);
        }
      } catch {
        errors.push(`${prefix}: cannot read ledger for promotedLedgerId (missing or invalid JSON)`);
      }
    }
  }
  if (entry.promotedNicheFile != null && !validNicheFile(entry.promotedNicheFile, repoRoot)) {
    errors.push(`${prefix}: promotedNicheFile must reference an existing directors/niches/*.md file inside the repository`);
  }

  const strings = [];
  try {
    const text = JSON.stringify(entry, (key, value) => {
      if (typeof value === 'string') strings.push(value);
      return value;
    });
    checkPrivacy(text, prefix, errors, strings);
  } catch {
    errors.push(`${prefix}: entry must be JSON serializable`);
  }
  return errors;
}

export function validateCalibration(calibrationPath = CALIBRATION_PATH, { repoRoot = REPO_ROOT, ledgerPath = LEDGER_PATH } = {}) {
  const errors = [];
  const warnings = [];
  const invalid = { ok: false, errors, warnings, count: 0, entries: [] };
  let raw;
  let calibration;
  try {
    raw = fs.readFileSync(calibrationPath, 'utf8').replace(/^\uFEFF/, '');
    calibration = JSON.parse(raw);
  } catch (err) {
    errors.push(err.code === 'ENOENT' ? 'Calibration file not found' : 'Cannot read calibration file or invalid JSON');
    return invalid;
  }

  checkPrivacy(raw, 'calibration.json', errors);
  if (!calibration || typeof calibration !== 'object' || Array.isArray(calibration)) {
    errors.push('Calibration root must be a JSON object');
    return invalid;
  }
  const { entries } = calibration;
  if (calibration.schemaVersion !== 1 || !Array.isArray(entries)) {
    errors.push('Calibration requires schemaVersion 1 and an entries array');
    return invalid;
  }

  const seen = new Set();
  for (const [index, entry] of entries.entries()) {
    const prefix = `entries[${index}]`;
    errors.push(...validateCalibrationEntry(entry, { repoRoot, ledgerPath, prefix }));
    if (typeof entry?.id !== 'string') continue;
    if (seen.has(entry.id)) errors.push(`${prefix}: duplicate entry id`);
    seen.add(entry.id);
  }
  return { ok: errors.length === 0, errors, warnings, count: entries.length, entries };
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Exclusive lock file shared by every process appending to the same calibration file.
// An existing lock is never deleted: if it cannot be acquired in time, the append fails cleanly.
function acquireLock(lockPath, timeoutMs = LOCK_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 0; ; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      try {
        fs.writeSync(fd, String(process.pid));
      } catch {
        // The pid is informational only.
      }
      return fd;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      if (Date.now() >= deadline) return null;
      sleepSync(Math.min(50, 2 + attempt * 2) + Math.floor(Math.random() * 8));
    }
  }
}

export function appendCalibrationEntry(entry, calibrationPath = CALIBRATION_PATH, { repoRoot = REPO_ROOT, ledgerPath = LEDGER_PATH } = {}) {
  const errors = [];
  const warnings = [];

  // Validate and write the exact JSON that will land on disk, so toJSON cannot smuggle fields past validation.
  let canonical;
  try {
    const text = JSON.stringify(entry);
    if (typeof text !== 'string') throw new TypeError('not serializable');
    canonical = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['entry must be JSON serializable'], warnings, count: 0, entry: null };
  }

  const dir = path.dirname(path.resolve(calibrationPath));
  const lockPath = calibrationPath + '.lock';
  let lockFd = null;
  try {
    fs.mkdirSync(dir, { recursive: true });
    lockFd = acquireLock(lockPath);
  } catch (err) {
    return { ok: false, errors: [`Cannot create calibration lock file (${err.code || 'lock error'})`], warnings, count: 0, entry: null };
  }
  if (lockFd === null) {
    return { ok: false, errors: [`Calibration file is locked by another process (${path.basename(lockPath)}); try again`], warnings, count: 0, entry: null };
  }

  try {
    let existing = { schemaVersion: 1, entries: [] };
    if (fs.existsSync(calibrationPath)) {
      const current = validateCalibration(calibrationPath, { repoRoot, ledgerPath });
      if (!current.ok) {
        return { ok: false, errors: current.errors, warnings: current.warnings, count: current.count, entry: null };
      }
      existing = loadCalibration(calibrationPath);
    }

    const count = existing.entries.length;
    errors.push(...validateCalibrationEntry(canonical, { repoRoot, ledgerPath }));
    if (typeof canonical?.id === 'string' && existing.entries.some(e => e?.id === canonical.id)) {
      errors.push('Duplicate entry id already exists in calibration');
    }
    if (errors.length) return { ok: false, errors, warnings, count, entry: null };

    const next = { ...existing, entries: [...existing.entries, canonical] };
    const tmpPath = path.join(dir, `.calibration.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
    try {
      fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2) + '\n', 'utf8');
      fs.renameSync(tmpPath, calibrationPath);
    } catch (err) {
      errors.push(`Failed to write calibration file (${err.code || 'write error'})`);
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        warnings.push('Failed to clean up temporary calibration file');
      }
      return { ok: false, errors, warnings, count, entry: null };
    }
    return { ok: true, errors, warnings, count: next.entries.length, entry: canonical };
  } finally {
    try {
      fs.closeSync(lockFd);
    } catch {
      // Already closed.
    }
    try {
      fs.unlinkSync(lockPath);
    } catch {
      // Lock already gone.
    }
  }
}

export function computeCalibrationStats(calibrationPath = CALIBRATION_PATH, {
  minSamples = 3, alertThreshold = 0.60, slopFalsePassThreshold = 0.25,
  repoRoot = REPO_ROOT, ledgerPath = LEDGER_PATH,
} = {}) {
  const argErrors = [];
  if (!Number.isInteger(minSamples) || minSamples < 1) argErrors.push('minSamples must be an integer of at least 1');
  if (!Number.isFinite(alertThreshold) || alertThreshold < 0 || alertThreshold > 1) argErrors.push('alertThreshold must be a number from 0 to 1');
  if (!Number.isFinite(slopFalsePassThreshold) || slopFalsePassThreshold < 0 || slopFalsePassThreshold > 1) {
    argErrors.push('slopFalsePassThreshold must be a number from 0 to 1');
  }
  if (argErrors.length) {
    return { ok: false, totalEntries: 0, byVerdict: {}, byMedium: {}, judges: {}, directors: {}, alerts: [], errors: argErrors, warnings: [] };
  }

  const { ok, entries, errors, warnings } = validateCalibration(calibrationPath, { repoRoot, ledgerPath });
  const byVerdict = {};
  const byMedium = {};
  const judges = {};
  const directors = {};
  const alerts = [];
  const result = { ok, totalEntries: ok ? entries.length : 0, byVerdict, byMedium, judges, directors, alerts, errors, warnings };
  if (!ok) return result;

  const roles = { judge: judges, director: directors };
  for (const entry of entries) {
    byVerdict[entry.verdict] = (byVerdict[entry.verdict] || 0) + 1;
    byMedium[entry.medium] = (byMedium[entry.medium] || 0) + 1;
    const ownerPositive = entry.verdict === 'pick' || entry.verdict === 'blend';
    for (const [role, families] of Object.entries(roles)) {
      const verdict = entry[`${role}Verdict`];
      if (verdict == null) continue;
      const family = canonicalModelFamily(entry[`${role}ModelFamily`]);
      if (!Object.hasOwn(families, family)) {
        families[family] = { samples: 0, agreed: 0, disagreed: 0, agreementRate: 0, slopSamples: 0, slopFalsePasses: 0, slopFalsePassRate: 0 };
      }
      const bucket = families[family];
      const reviewerPositive = verdict === 'pass';
      bucket.samples++;
      if (ownerPositive === reviewerPositive) bucket.agreed++;
      else bucket.disagreed++;
      if (entry.verdict === 'reject_slop') {
        bucket.slopSamples++;
        if (reviewerPositive) bucket.slopFalsePasses++;
      }
    }
  }

  for (const [role, families] of Object.entries(roles)) {
    for (const [modelFamily, bucket] of Object.entries(families)) {
      const { samples, agreed, slopSamples, slopFalsePasses } = bucket;
      const agreementRate = samples ? Number((agreed / samples).toFixed(4)) : 0;
      const slopFalsePassRate = slopSamples ? Number((slopFalsePasses / slopSamples).toFixed(4)) : 0;
      bucket.agreementRate = agreementRate;
      bucket.slopFalsePassRate = slopFalsePassRate;

      const reasons = [];
      if (samples >= minSamples && agreementRate < alertThreshold) reasons.push('low agreement');
      if (slopSamples >= Math.min(2, minSamples) && slopFalsePassRate > slopFalsePassThreshold) reasons.push('high slop false-pass rate');
      if (reasons.length) {
        alerts.push({ role, modelFamily, reason: reasons.join(' and '), samples, agreementRate, slopSamples, slopFalsePassRate });
      }
    }
  }
  return result;
}
