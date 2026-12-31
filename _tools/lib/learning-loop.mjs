/**
 * Safeguard 7 — Continuous Learning Loop validator and ledger logger.
 * Zero external dependencies. Pure Node ESM.
 *
 * Enforces the 7-stage traceable loop:
 *   correction -> rootCause -> principle -> implementation
 *   -> regressionTestId -> independentVerification -> permanentLesson
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isSelfReviewer } from './gates.mjs';
import { REPO_ROOT, readJson } from './evidence.mjs';

export const LEDGER_PATH = path.join(REPO_ROOT, '05_learning', 'ledger.json');

export const REQUIRED_STAGES = [
  'correction',
  'rootCause',
  'principle',
  'implementation',
  'regressionTestId',
  'independentVerification',
  'permanentLesson',
];

const ENTRY_ID_RE = /^L-\d{2,}$/;
const REGRESSION_ID_RE = /^R-\d{2,}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const PRIVACY_PATTERNS = [
  { label: 'Windows user path', re: /[A-Za-z]:[\\/]Users[\\/]/i },
  { label: 'POSIX home path', re: /(?:^|[^A-Za-z0-9_])(?:\/Users\/|\/home\/)[A-Za-z0-9._-]+/ },
  { label: 'Windows drive path', re: /\b[A-Za-z]:\\[^\s"'`]+/ },
  { label: 'file URI', re: /file:\/\/\/[^\s"'`]+/i },
  { label: 'email address', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ },
  { label: 'phone number', re: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/ },
  {
    label: 'street address',
    re: /\b\d{1,5}\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Ct|Court|Way)\b/,
  },
];

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function checkPrivacyLeaks(text, label, errors) {
  for (const rule of PRIVACY_PATTERNS) {
    if (rule.re.test(text)) {
      errors.push(`Privacy leak (${rule.label}) found in ${label}`);
    }
  }
}

function resolveRepoRelativePath(repoRoot, relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) {
    return { ok: false, reason: 'must be a non-empty repo-relative path' };
  }
  const trimmed = relPath.trim();
  if (/^[A-Za-z]:/.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('\\') || path.isAbsolute(trimmed)) {
    return { ok: false, reason: `must be repo-relative, not absolute ("${trimmed}")` };
  }
  const normalizedRoot = path.resolve(repoRoot);
  const fullPath = path.resolve(normalizedRoot, trimmed);
  const relFromRoot = path.relative(normalizedRoot, fullPath);
  if (!relFromRoot || relFromRoot.startsWith('..') || path.isAbsolute(relFromRoot)) {
    return { ok: false, reason: `escapes repository root ("${trimmed}")` };
  }
  return { ok: true, fullPath, normalized: trimmed };
}

function validateEntry(entry, { repoRoot, prefix, ledgerPath } = {}) {
  const errors = [];

  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    errors.push(`${prefix}: entry must be a JSON object`);
    return errors;
  }

  if (typeof entry.id !== 'string' || !ENTRY_ID_RE.test(entry.id)) {
    errors.push(`${prefix}: invalid id "${entry.id ?? ''}" (expected /^L-\\d{2,}$/)`);
  }

  if (!isValidIsoDate(entry.date)) {
    errors.push(`${prefix}: invalid date "${entry.date ?? ''}" (expected YYYY-MM-DD)`);
  }

  for (const stage of REQUIRED_STAGES) {
    if (!(stage in entry) || entry[stage] === undefined || entry[stage] === null) {
      errors.push(`${prefix}: missing required stage "${stage}"`);
    }
  }

  for (const textStage of ['correction', 'rootCause', 'principle', 'permanentLesson']) {
    if (entry[textStage] !== undefined && entry[textStage] !== null) {
      if (typeof entry[textStage] !== 'string' || entry[textStage].trim().length === 0) {
        errors.push(`${prefix}: stage "${textStage}" must be a non-empty string`);
      }
    }
  }

  if (entry.implementation !== undefined && entry.implementation !== null) {
    if (!Array.isArray(entry.implementation) || entry.implementation.length === 0) {
      errors.push(`${prefix}: stage "implementation" must be a non-empty array of repo-relative file paths`);
    } else {
      for (let i = 0; i < entry.implementation.length; i++) {
        const rel = entry.implementation[i];
        const checked = resolveRepoRelativePath(repoRoot, rel);
        if (!checked.ok) {
          errors.push(`${prefix}: implementation[${i}] ${checked.reason}`);
        } else if (!fs.existsSync(checked.fullPath)) {
          errors.push(`${prefix}: implementation file does not exist on disk: "${checked.normalized}"`);
        }
      }
    }
  }

  if (entry.regressionTestId !== undefined && entry.regressionTestId !== null) {
    if (typeof entry.regressionTestId !== 'string' || !REGRESSION_ID_RE.test(entry.regressionTestId)) {
      errors.push(`${prefix}: invalid regressionTestId "${entry.regressionTestId}" (expected /^R-\\d{2,}$/)`);
    }
  }

  if (entry.independentVerification !== undefined && entry.independentVerification !== null) {
    const iv = entry.independentVerification;
    if (typeof iv !== 'object' || Array.isArray(iv)) {
      errors.push(`${prefix}: independentVerification must be an object`);
    } else {
      if (iv.verified !== true) {
        errors.push(`${prefix}: independentVerification.verified must be true`);
      }
      const verifier = typeof iv.verifiedBy === 'string' ? iv.verifiedBy.trim() : '';
      if (!verifier) {
        errors.push(`${prefix}: independentVerification.verifiedBy must be a non-empty string`);
      } else if (isSelfReviewer(verifier)) {
        errors.push(`${prefix}: independentVerification.verifiedBy cannot be "${verifier}" (independent reviewer required)`);
      }
      const proof = resolveRepoRelativePath(repoRoot, iv.evidence);
      const stat = proof.ok ? fs.statSync(proof.fullPath, { throwIfNoEntry: false }) : null;
      const file = stat?.isFile() && fs.realpathSync(proof.fullPath);
      const isLedger = candidate => {
        const ledger = fs.statSync(candidate, { throwIfNoEntry: false });
        return ledger && ledger.dev === stat.dev && ledger.ino === stat.ino;
      };
      if (!file || isLedger(LEDGER_PATH) || isLedger(ledgerPath) ||
          !resolveRepoRelativePath(repoRoot, path.relative(repoRoot, file)).ok ||
          !fs.readFileSync(file, 'utf8').match(/\bR-\d+\b/g)?.includes(entry.regressionTestId)) {
        errors.push(prefix + ': independentVerification.evidence must link a repository file containing the regression ID.');
      }
      if (!isValidIsoDate(iv.verifiedAt)) {
        errors.push(`${prefix}: independentVerification.verifiedAt must be a valid YYYY-MM-DD date`);
      }
    }
  }

  checkPrivacyLeaks(JSON.stringify(entry), prefix, errors);

  return errors;
}

function checkRegressionReferences(entries, { repoRoot = REPO_ROOT, strictTests = false } = {}, errors, warnings) {
  const regTestPath = path.join(repoRoot, '_tools', 'regressions.test.mjs');
  if (!fs.existsSync(regTestPath)) {
    const msg = '_tools/regressions.test.mjs not found; skipping regressionTestId cross-check';
    if (strictTests) {
      errors.push(`${msg} (--strict-tests enabled)`);
    } else {
      warnings.push(msg);
    }
    return;
  }

  const rawSource = fs.readFileSync(regTestPath, 'utf8');
  // Strip block and line comments so a comment mentioning R-01..R-06 can never satisfy strict test verification.
  const stripped = rawSource
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\r\n]*/g, '$1');
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e || typeof e.regressionTestId !== 'string' || !REGRESSION_ID_RE.test(e.regressionTestId)) continue;
    const declRe = new RegExp(`\\b(?:test|it)\\s*\\(\\s*['"\`][^'"\`]*\\b${escapeRegExp(e.regressionTestId)}\\b`);
    if (!declRe.test(stripped)) {
      errors.push(`entries[${i}](${e.id || 'no-id'}): regressionTestId "${e.regressionTestId}" has no live test(...) declaration in _tools/regressions.test.mjs`);
    }
  }
}

export function loadLedger(ledgerPath = LEDGER_PATH) {
  return readJson(ledgerPath);
}

export function validateLedger(ledgerPath = LEDGER_PATH, { repoRoot = REPO_ROOT, strictTests = false } = {}) {
  const errors = [];
  const warnings = [];

  if (!fs.existsSync(ledgerPath)) {
    return {
      ok: false,
      errors: [`Ledger file not found: ${ledgerPath}`],
      warnings,
      count: 0,
      entries: [],
    };
  }

  let raw;
  let ledger;
  try {
    raw = fs.readFileSync(ledgerPath, 'utf8').replace(/^\uFEFF/, '');
    ledger = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON in learning ledger: ${err.message}`],
      warnings,
      count: 0,
      entries: [],
    };
  }

  checkPrivacyLeaks(raw, 'ledger.json', errors);

  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger)) {
    return {
      ok: false,
      errors: [...errors, 'Ledger root must be a JSON object'],
      warnings,
      count: 0,
      entries: [],
    };
  }

  if (ledger.schemaVersion !== 1) {
    errors.push(`Unsupported ledger schemaVersion "${ledger.schemaVersion}" (expected 1)`);
  }

  if (!Array.isArray(ledger.entries)) {
    errors.push('Ledger "entries" must be an array');
    return { ok: false, errors, warnings, count: 0, entries: [] };
  }

  const seenIds = new Set();
  const seenRegressionIds = new Set();

  for (let i = 0; i < ledger.entries.length; i++) {
    const entry = ledger.entries[i];
    const prefix = `entries[${i}](${entry?.id || 'no-id'})`;
    const entryErrors = validateEntry(entry, { repoRoot, prefix, ledgerPath });
    errors.push(...entryErrors);

    if (typeof entry?.id === 'string' && ENTRY_ID_RE.test(entry.id)) {
      if (seenIds.has(entry.id)) {
        errors.push(`${prefix}: duplicate entry id "${entry.id}"`);
      }
      seenIds.add(entry.id);
    }

    if (typeof entry?.regressionTestId === 'string' && REGRESSION_ID_RE.test(entry.regressionTestId)) {
      if (seenRegressionIds.has(entry.regressionTestId)) {
        warnings.push(`${prefix}: regressionTestId "${entry.regressionTestId}" is shared with an earlier entry`);
      }
      seenRegressionIds.add(entry.regressionTestId);
    }
  }

  checkRegressionReferences(ledger.entries, { repoRoot, strictTests }, errors, warnings);

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    count: ledger.entries.length,
    entries: ledger.entries,
  };
}

export function appendLearningEntry(entry, ledgerPath = LEDGER_PATH, { repoRoot = REPO_ROOT, strictTests = false } = {}) {
  const errors = [];
  const warnings = [];

  let ledger;
  if (fs.existsSync(ledgerPath)) {
    try {
      ledger = loadLedger(ledgerPath);
    } catch (err) {
      return { ok: false, errors: [`Failed to read existing ledger: ${err.message}`], warnings, count: 0, entry: null };
    }
    if (!ledger || typeof ledger !== 'object' || ledger.schemaVersion !== 1 || !Array.isArray(ledger.entries)) {
      return { ok: false, errors: ['Existing ledger has invalid schema (expected schemaVersion: 1 and entries array)'], warnings, count: 0, entry: null };
    }
  } else {
    ledger = { schemaVersion: 1, entries: [] };
  }

  const entryPrefix = `entry(${entry?.id || 'no-id'})`;
  errors.push(...validateEntry(entry, { repoRoot, prefix: entryPrefix, ledgerPath }));

  if (typeof entry?.id === 'string' && ledger.entries.some((e) => e?.id === entry.id)) {
    errors.push(`${entryPrefix}: duplicate entry id "${entry.id}" already exists in ledger`);
  }

  checkRegressionReferences([entry], { repoRoot, strictTests }, errors, warnings);

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      warnings,
      count: ledger.entries.length,
      entry: null,
    };
  }

  const nextLedger = {
    schemaVersion: 1,
    entries: [...ledger.entries, entry],
  };

  const dir = path.dirname(path.resolve(ledgerPath));
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = path.join(dir, `.ledger.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(nextLedger, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpPath, ledgerPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup errors
    }
    throw err;
  }

  return {
    ok: true,
    errors: [],
    warnings,
    count: nextLedger.entries.length,
    entry,
  };
}
