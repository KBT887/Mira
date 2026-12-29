/**
 * Evidence loader and strict validator for Mira's 01_evidence/ collections.
 * Zero external dependencies. Enforces _shared/lesson.md schema, unique IDs,
 * timestamp bounds, and verified audit provenance.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const EVIDENCE_DIR = path.join(REPO_ROOT, '01_evidence');

export const ALLOWED_TOPICS = new Set([
  'research', 'strategy', 'branding', 'logo', 'typography', 'color',
  'layout', 'interaction', 'motion', 'spatial', 'ios', 'android',
  'accessibility', 'ux', 'testing', 'handoff', 'critique', 'imagery', 'copy',
]);

export const ALLOWED_BASIS = new Set(['both', 'visual', 'limited', 'excluded']);
export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
export const TIME_RE = /^(?:\d+:[0-5]\d|\d+:[0-5]\d:[0-5]\d)$/;

export function parseTimestampSeconds(at) {
  if (at === 'frames' || at === 'notes') return null;
  if (typeof at !== 'string' || !TIME_RE.test(at)) return NaN;
  const parts = at.split(':').map(Number);
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

export function readJson(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

export function loadSources(evidenceDir = EVIDENCE_DIR) {
  return readJson(path.join(evidenceDir, 'sources.json'));
}

export function listCollections(sources) {
  return [...new Set(Object.values(sources).map((s) => s.collection))].sort();
}

export function loadAllEvidence(evidenceDir = EVIDENCE_DIR) {
  const sources = loadSources(evidenceDir);
  const collections = listCollections(sources);
  const videos = [];
  const byId = new Map();

  for (const col of collections) {
    const file = path.join(evidenceDir, `${col}.json`);
    const arr = readJson(file);
    for (const rec of arr) {
      const enriched = {
        ...rec,
        collection: col,
        source: sources[rec.id] || null,
      };
      videos.push(enriched);
      byId.set(rec.id, enriched);
    }
  }
  return { sources, collections, videos, byId };
}

export function validateEvidence(evidenceDir = EVIDENCE_DIR, { requireVerified = false } = {}) {
  const errors = [];
  const warnings = [];
  const sources = loadSources(evidenceDir);
  const policyPath = path.join(evidenceDir, 'data-provenance.json');
  const { reviewAfterDays } = fs.existsSync(policyPath) ? readJson(policyPath) : {};
  if (requireVerified && !reviewAfterDays) errors.push('Missing data-provenance.json review intervals');
  const sourceIds = new Set(Object.keys(sources));
  const collections = listCollections(sources);
  const seenIds = new Set();

  let totalVideos = 0;
  let activeLessons = 0;
  let excludedVideos = 0;
  let verifiedVideos = 0;
  const topicCounts = {};

  for (const col of collections) {
    const file = path.join(evidenceDir, `${col}.json`);
    if (!fs.existsSync(file)) {
      errors.push(`Missing collection file: ${col}.json`);
      continue;
    }
    let arr;
    try {
      arr = readJson(file);
    } catch (err) {
      errors.push(`Invalid JSON in ${col}.json: ${err.message}`);
      continue;
    }
    if (!Array.isArray(arr)) {
      errors.push(`${col}.json must be a JSON array`);
      continue;
    }
    for (let vi = 0; vi < arr.length; vi++) {
      const v = arr[vi];
      const prefix = `${col}.json[${vi}](${v?.id || 'no-id'})`;
      totalVideos++;

      if (!v || typeof v !== 'object') {
        errors.push(`${prefix}: record must be an object`);
        continue;
      }
      if (!VIDEO_ID_RE.test(v.id || '')) {
        errors.push(`${prefix}: invalid 11-char video id`);
      }
      if (seenIds.has(v.id)) {
        errors.push(`${prefix}: duplicate video id across collections`);
      }
      seenIds.add(v.id);

      const src = sources[v.id];
      if (!src) {
        errors.push(`${prefix}: missing from sources.json`);
      } else if (src.collection !== col) {
        errors.push(`${prefix}: sources.json collection mismatch (${src.collection} vs ${col})`);
      }

      if (typeof v.title !== 'string' || v.title.trim().length < 2) {
        errors.push(`${prefix}: missing title`);
      }
      if (!ALLOWED_BASIS.has(v.basis)) {
        errors.push(`${prefix}: invalid basis "${v.basis}"`);
      }
      if (!Array.isArray(v.lessons)) {
        errors.push(`${prefix}: lessons must be an array`);
        continue;
      }

      if (v.basis === 'excluded') {
        excludedVideos++;
        if (v.lessons.length !== 0) {
          errors.push(`${prefix}: excluded video must have lessons: []`);
        }
        if (typeof v.reason !== 'string' || v.reason.trim().length < 4) {
          errors.push(`${prefix}: excluded video must include a non-empty reason`);
        }
      } else {
        if (v.lessons.length === 0) {
          errors.push(`${prefix}: non-excluded video (${v.basis}) has 0 lessons (should be excluded)`);
        }
      }

      if (v.verified) {
        const { auditedAt, frames, note, keptCount, heldCount } = v.verified;
        const date = Date.parse(auditedAt);
        if (frames !== true || typeof note !== 'string' || !note.trim()
            || keptCount !== v.lessons.length || !Number.isInteger(heldCount) || heldCount < 0
            || !Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== auditedAt) {
          errors.push(`${prefix}: invalid verified metadata object`);
        } else {
          verifiedVideos++;
          if (v.basis !== 'excluded' && reviewAfterDays) {
            const days = reviewAfterDays[v.basis];
            if (!Number.isInteger(days) || days < 1) errors.push(`Invalid review interval for ${v.basis}`);
            else if (Date.now() >= date + days * 86400000) warnings.push(`${prefix}: review due (audited ${auditedAt})`);
          }
        }
      } else if (requireVerified) {
        errors.push(`${prefix}: missing independent verification audit metadata`);
      }

      const seenLessons = new Set();
      for (let li = 0; li < v.lessons.length; li++) {
        const l = v.lessons[li];
        const lp = `${prefix}.lessons[${li + 1}]`;
        if (!ALLOWED_TOPICS.has(l.topic)) {
          errors.push(`${lp}: invalid topic "${l.topic}"`);
        }
        const secs = parseTimestampSeconds(l.at);
        if (Number.isNaN(secs)) {
          errors.push(`${lp}: invalid timestamp "${l.at}"`);
        } else if (secs !== null && src && typeof src.seconds === 'number' && secs > src.seconds + 5) {
          errors.push(`${lp}: timestamp ${l.at} (${secs}s) exceeds video duration ${src.seconds}s`);
        }
        for (const field of ['when', 'do', 'check']) {
          if (typeof l[field] !== 'string' || l[field].trim().length < 10) {
            errors.push(`${lp}: field "${field}" must be a concrete sentence (>=10 chars)`);
          }
        }
        const fp = `${l.topic}|${(l.when || '').trim().toLowerCase()}|${(l.do || '').trim().toLowerCase()}`;
        if (seenLessons.has(fp)) {
          warnings.push(`${lp}: duplicate lesson text inside video`);
        }
        seenLessons.add(fp);
        activeLessons++;
        topicCounts[l.topic] = (topicCounts[l.topic] || 0) + 1;
      }
    }
  }

  for (const sid of sourceIds) {
    if (!seenIds.has(sid)) {
      errors.push(`sources.json video ${sid} is missing from ${sources[sid].collection}.json`);
    }
  }

  // Privacy guard: ensure no user home paths leaked into public evidence JSON
  const homeLeakRe = /[A-Za-z]:\\Users\\|\/Users\/|\/home\//i;
  for (const col of collections) {
    const file = path.join(evidenceDir, `${col}.json`);
    if (fs.existsSync(file) && homeLeakRe.test(fs.readFileSync(file, 'utf8'))) {
      errors.push(`Privacy leak: local user path found inside 01_evidence/${col}.json`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      collections: collections.length,
      totalVideos,
      usableVideos: totalVideos - excludedVideos,
      excludedVideos,
      verifiedVideos,
      activeLessons,
      topicCounts,
    },
  };
}
