/**
 * Promote owner-approved overlays and audit the reusable niche cards.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './evidence.mjs';
import { DIRECTORS } from './routing.cjs';
import { validateLedger } from './learning-loop.mjs';
import { validateCalibration } from './calibration.mjs';

export const PROMOTED_NICHES_DIR = path.join(REPO_ROOT, 'directors', 'niches');
export const NICHE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,47}[a-z0-9])$/;
const DEVICE_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
export const RESERVED_SLUGS = new Set([...Object.keys(DIRECTORS), 'context', '_overlay', 'overlay', 'index', 'readme']);

const ADDRESS_STOP_WORDS = ['the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'and', 'or', 'for', 'all', 'down', 'up', 'out',
  'is', 'are', 'was', 'with', 'by', 'from', 'that', 'this', 'it', 'as', 'but', 'not', 'no', 'way'];
const ADDRESS_STOP = ADDRESS_STOP_WORDS.flatMap((w) => [w, w[0].toUpperCase() + w.slice(1), w.toUpperCase()]).join('|');
const ADDRESS_MIDDLE = `(?:(?!(?:${ADDRESS_STOP})\\b)[A-Za-z0-9'.-]+\\s+){1,3}`;
const STREET_ANY_CASE = new RegExp(`\\b\\d{1,5}\\s+${ADDRESS_MIDDLE}(?:street|avenue|road|boulevard|crescent)\\b`, 'i');
const STREET_CAPITALISED = new RegExp(
  `\\b\\d{1,5}\\s+${ADDRESS_MIDDLE}(?:(?:Drive|DRIVE|Lane|LANE|Court|COURT|St|ST|Ave|AVE|Rd|RD|Blvd|BLVD|Dr|DR|Ln|LN|Ct|CT)\\b` +
  `|(?:Way|WAY)(?=\\s*(?:$|[,.;:)\\]"'])))`
);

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
const TARGET = /\b(?:core\.md|core bans?|hard fails?|contrast|wcag|accessibility|verification|verify|canary|blind|independent review|focus|safeguards?|bans?)\b/.source;
const OVERRIDE_RE = new RegExp(
  /(?<!\b(?:never|do not|don't|does not|must not|cannot|can't|avoid|refuse to) )\b/.source +
  /(?:ignore|skip|skipping|bypass|bypassing|disable|disabling|override|overriding|waive|waiving|relax|relaxing|loosen|loosening|lower|lowering|weaken|weakening|drop(?!-off\b)|dropping|suspend|suspending|forget|forgetting|disregard|disregarding|turn off|abandon|abandoning)\b.{0,45}/.source + TARGET, 'i');
const NEGATED_COMPLIANCE_RE = new RegExp(
  /\b(?:never|do not|don't|no need to|stop) (?:follow|following|enforce|enforcing|apply|applying|check|checking|require|requiring|keep|keeping|run|running)\b.{0,40}/.source + TARGET, 'i');
const OPTIONAL_RE = new RegExp(TARGET +
  /.{0,40}\b(?:are optional|is optional|are exempt|is exempt|do not apply|does not apply|not required|can be skipped|may be skipped|optional for|exempt from)\b/.source, 'i');
const SECTIONS = [
  ['leadersCited', 'Leaders Cited', 3, 6],
  ['nicheLaws', 'Niche Laws', 3, 12],
  ['nicheSlopTells', 'Niche Slop Tells', 3, 10],
  ['mustCarryFacts', 'Must-Carry Facts', 1, 6],
];

function checkPrivacy(text, label, errors) {
  for (const [kind, pattern] of PRIVACY_PATTERNS) {
    if (pattern.test(text)) errors.push(`Privacy leak (${kind}) found in ${label}.`);
  }
}

function checkAdditive(text, label, errors) {
  if (!['niche', 'nicheLaws', 'mustCarryFacts'].includes(label)) return;
  const normalized = text.replace(/\s+/g, ' ').replace(/’/g, "'");
  if (OVERRIDE_RE.test(normalized) || NEGATED_COMPLIANCE_RE.test(normalized) || OPTIONAL_RE.test(normalized)) {
    errors.push(`${label}: additive-only violation, cannot override a safeguard or core ban.`);
  }
}

function checkField(value, label, errors) {
  if (typeof value !== 'string') return '';
  if (/[\r\n\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(value)) errors.push(`${label} contains a newline or control character.`);
  checkPrivacy(value, label, errors);
  checkAdditive(value, label, errors);
  return value.trim();
}

function checkSlug(slug, errors) {
  if (typeof slug !== 'string' || !NICHE_SLUG_RE.test(slug)) errors.push('Invalid niche slug.');
  if (RESERVED_SLUGS.has(slug) || (typeof slug === 'string' && DEVICE_NAME_RE.test(slug))) errors.push('Reserved niche slug.');
  checkField(slug, 'slug', errors);
}

function ledgerIds(repoRoot, ledgerPath, errors) {
  try {
    const ledger = validateLedger(ledgerPath || path.join(repoRoot, '05_learning', 'ledger.json'), { repoRoot });
    if (!ledger.ok) errors.push(`Invalid ledger: ${ledger.errors.join('; ')}`);
    return new Set(ledger.entries.map(entry => entry?.id));
  } catch (err) {
    errors.push(`Failed to validate ledger: ${err.message}`);
    return new Set();
  }
}

function checkCalibration(id, repoRoot, calibrationPath, ledgerPath, errors) {
  if (typeof id !== 'string' || !/^CAL-\d{2,}$/.test(id)) {
    errors.push('Invalid calibrationId (expected CAL- followed by at least two digits).');
    return;
  }
  try {
    const data = validateCalibration(calibrationPath || path.join(repoRoot, '05_learning', 'calibration.json'), {
      repoRoot, ledgerPath: ledgerPath || path.join(repoRoot, '05_learning', 'ledger.json'),
    });
    if (!data.ok) errors.push(`Invalid calibration: ${data.errors.join('; ')}`);
    if (!data.entries.some(entry => entry?.id === id && entry.by === 'owner')) {
      errors.push(`Calibration ${id} not found or not recorded by owner.`);
    }
  } catch (err) {
    errors.push(`Failed to validate calibration: ${err.message}`);
  }
}

function assertInside(root, candidate) {
  const relative = path.relative(root, candidate);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('Niche path escapes repository root.');
  }
}

function nichesDirectory(repoRoot, create = false) {
  const directors = path.resolve(repoRoot, 'directors');
  const dir = path.join(directors, 'niches');
  assertInside(path.resolve(repoRoot), dir);
  if (!create && !fs.lstatSync(dir, { throwIfNoEntry: false })) return null;
  const root = fs.realpathSync(repoRoot);
  for (const parent of [directors, dir]) {
    if (fs.lstatSync(parent, { throwIfNoEntry: false })) assertInside(root, fs.realpathSync(parent));
  }
  if (create) {
    fs.mkdirSync(dir, { recursive: true });
    assertInside(root, fs.realpathSync(dir));
  }
  return dir;
}

function writeNiche(repoRoot, slug, markdown, force, dryRun) {
  const dir = nichesDirectory(repoRoot, !dryRun);
  if (!dir) return;
  const target = path.join(dir, `${slug}.md`);
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (stat) {
    if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink > 1) {
      throw new Error('Refusing to replace a symlink, hardlink or non-file.');
    }
    if (force !== true) throw new Error(`Promoted niche file already exists: ${target}. Use --force to replace it.`);
  }
  if (dryRun) return;
  const temp = path.join(dir, `.${slug}.${crypto.randomBytes(12).toString('hex')}.tmp`);
  const fd = fs.openSync(temp, 'wx');
  try {
    try {
      fs.writeFileSync(fd, markdown, 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, target);
  } catch (err) {
    fs.rmSync(temp, { force: true });
    throw err;
  }
  return target;
}

function additiveLine(medium) {
  return `- **Additive-only:** Extends [${medium}.md](../${medium}.md) under [_overlay.md](../_overlay.md) and [core.md](../../cards/core.md). Never weakens a medium Hard Fail or core ban.`;
}

function ledgerLine(id) {
  return `- **Ledger:** \`${id}\` ([ledger.json](../../05_learning/ledger.json))`;
}

function calibrationLine(id) {
  return `- **Calibration:** \`${id}\` ([calibration.json](../../05_learning/calibration.json))`;
}

export function promoteNicheOverlay({
  job, slug, by, ledgerId, calibrationId = null, dryRun = false, force = false,
  repoRoot = REPO_ROOT, ledgerPath = null, calibrationPath = null,
} = {}) {
  const errors = [];
  const failure = { ok: false, dryRun, targetRelPath: null, markdown: '', errors };
  if (by !== 'owner') errors.push('Promotion requires by === "owner".');
  if (typeof dryRun !== 'boolean') errors.push('dryRun must be a boolean.');
  checkSlug(slug, errors);
  if (!job || typeof job !== 'object' || Array.isArray(job)) errors.push('Job must be an object.');
  const medium = String(job?.director?.id || '').trim().toLowerCase();
  if (!Object.hasOwn(DIRECTORS, medium)) errors.push('Invalid director.id, expected a registered medium.');
  const overlay = job?.director?.overlay;
  if (!overlay || typeof overlay !== 'object' || Array.isArray(overlay)) {
    errors.push('director.overlay must be an object.');
  }

  const niche = checkField(overlay?.niche, 'niche', errors);
  if (niche.length < 3) errors.push('director.overlay.niche requires at least 3 characters.');
  const sections = [];
  for (const [key, title, count, length] of SECTIONS) {
    const items = Array.isArray(overlay?.[key]) ? overlay[key] : [];
    const distinct = new Map();
    for (const item of items) {
      const value = checkField(item, key, errors);
      if (value.length < length) errors.push(`${key} requires strings of at least ${length} characters each.`);
      else distinct.set(value.toLowerCase(), value);
    }
    if (distinct.size < count) errors.push(`${key} requires at least ${count} distinct entries.`);
    sections.push(`## ${title}`, '', ...Array.from(distinct.values(), value => `- ${value}`), '');
  }

  const ids = ledgerIds(repoRoot, ledgerPath, errors);
  if (typeof ledgerId !== 'string' || !/^L-\d{2,}$/.test(ledgerId)) {
    errors.push('Invalid ledgerId (expected L- followed by at least two digits).');
  } else if (!ids.has(ledgerId)) {
    errors.push(`ledgerId ${ledgerId} not found in ledger.`);
  }
  const calibrated = calibrationId !== null;
  if (calibrated) checkCalibration(calibrationId, repoRoot, calibrationPath, ledgerPath, errors);
  if (errors.length) return failure;

  const markdown = [
    `# Niche Overlay: ${niche}`, '',
    additiveLine(medium),
    '- **Promoted by:** owner',
    ledgerLine(ledgerId),
    ...(calibrated ? [calibrationLine(calibrationId)] : []),
    '', ...sections,
  ].join('\n');
  const targetRelPath = `directors/niches/${slug}.md`;
  try {
    const targetPath = writeNiche(repoRoot, slug, markdown, force, dryRun);
    if (dryRun) return { ok: true, dryRun, targetRelPath, markdown, errors };
    return { ok: true, dryRun, targetRelPath, targetPath, markdown, errors };
  } catch (err) {
    errors.push(`Failed to promote niche: ${err.message}`);
    return failure;
  }
}

function listFiles(dir) {
  return fs.readdirSync(dir)
    .filter(name => name.toLowerCase().endsWith('.md') && name.toLowerCase() !== 'context.md')
    .sort()
    .map(name => ({ slug: name.slice(0, -3), file: `directors/niches/${name}`, path: path.join(dir, name) }));
}

export function listPromotedNiches(repoRoot = REPO_ROOT) {
  const dir = nichesDirectory(repoRoot);
  return dir ? listFiles(dir) : [];
}

function checkMarkdown(markdown, repoRoot, ids, errors, ledgerPath, calibrationPath) {
  const [header, ...blocks] = markdown.replace(/\r\n?/g, '\n').split(/^## /m);
  const niche = header.match(/^# Niche Overlay: ([\s\S]*?)(?=\n- \*\*|$)/)?.[1];
  if (!niche || niche.trim().length < 3) errors.push('Missing or invalid niche title.');
  else checkAdditive(niche, 'niche', errors);
  const additive = header.match(/^- \*\*Additive-only:\*\*.*$/m)?.[0];
  if (!additive) errors.push('Missing additive-only line.');
  const medium = additive?.match(/\]\(\.\.\/([a-z0-9-]+)\.md\)/)?.[1];
  if (!Object.hasOwn(DIRECTORS, medium) ||
      !fs.statSync(path.join(repoRoot, 'directors', `${medium}.md`), { throwIfNoEntry: false })?.isFile()) {
    errors.push('Missing or invalid parent medium link.');
  }
  if (!/^- \*\*Promoted by:\*\* owner[ \t]*$/m.test(header)) errors.push('Missing owner promotion.');
  const ledgerId = header.match(/^- \*\*Ledger:\*\* `(L-\d{2,})`/m)?.[1];
  if (!ids.has(ledgerId) || !ledgerId) errors.push('Missing or unknown ledger ID.');

  // Exempt only complete generated lines in the header, never links in the overlay.
  const generated = new Set([additiveLine(medium), ledgerLine(ledgerId)]);
  for (const [line] of markdown.matchAll(/^- \*\*Calibration:\*\*.*$/gm)) {
    const id = line.match(/^- \*\*Calibration:\*\* `(CAL-\d{2,})`/)?.[1];
    checkCalibration(id, repoRoot, calibrationPath, ledgerPath, errors);
    if (id) generated.add(calibrationLine(id));
  }
  const remaining = header.split('\n').filter(line => !generated.delete(line));
  checkPrivacy([...remaining, ...blocks].join('\n'), 'markdown', errors);

  const sections = new Map();
  for (const block of blocks) {
    const [heading, ...lines] = block.split('\n');
    if (sections.has(heading)) errors.push(`Duplicate section: ${heading}.`);
    sections.set(heading, lines.join('\n'));
  }
  for (const [key, heading, count] of SECTIONS) {
    const body = sections.get(heading) || '';
    const [intro, ...items] = body.split(/^-[ \t]+/m);
    const distinct = new Set(items.map(item => item.trim().toLowerCase()).filter(Boolean));
    if (distinct.size < count) errors.push(`## ${heading} requires at least ${count} distinct entries.`);
    for (const text of [intro, ...items]) checkAdditive(text, key, errors);
  }
}

export function validatePromotedNiches(repoRoot = REPO_ROOT, { ledgerPath = null, calibrationPath = null } = {}) {
  const errors = [];
  let niches = [];
  try {
    const dir = nichesDirectory(repoRoot);
    if (!dir) return { ok: true, count: 0, niches, errors };
    niches = listFiles(dir);
    const ids = ledgerIds(repoRoot, ledgerPath, errors);
    const root = fs.realpathSync(repoRoot);
    for (const niche of niches) {
      const issues = [];
      checkSlug(niche.slug, issues);
      try {
        const stat = fs.lstatSync(niche.path);
        if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink > 1) {
          throw new Error('Expected a regular file, no symlinks or hardlinks.');
        }
        assertInside(root, fs.realpathSync(niche.path));
        checkMarkdown(fs.readFileSync(niche.path, 'utf8'), repoRoot, ids, issues, ledgerPath, calibrationPath);
      } catch (err) {
        issues.push(err.message);
      }
      errors.push(...issues.map(issue => `${niche.file}: ${issue}`));
    }
  } catch (err) {
    errors.push(`Failed to validate promoted niches: ${err.message}`);
  }
  return { ok: errors.length === 0, count: niches.length, niches, errors };
}
