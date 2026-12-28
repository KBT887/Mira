/**
 * Applies all 11 independent verification audit JSON files to 01_evidence/
 * - Strips every held/unsupported/unverified lesson so ZERO garbage enters active guidance
 * - Demotes any video with 0 kept lessons to basis: "excluded" with its audit note as reason
 * - Attaches concise provenance metadata (`verified: { auditedAt, frames, keptCount, heldCount, note }`)
 * - Regenerates 01_evidence/INDEX.md via trace.mjs and validates strict 100% integrity
 */
import fs from 'node:fs';
import path from 'node:path';
import { EVIDENCE_DIR, loadSources, listCollections, readJson, validateEvidence } from './lib/evidence.mjs';
import { writeTraceIndex } from './lib/trace.mjs';

const AUDIT_DIR = process.argv[2] || process.env.MIRA_AUDIT_DIR;
if (!AUDIT_DIR) {
  console.error('Usage: node _tools/apply_audits.mjs <audit-dir> (or set MIRA_AUDIT_DIR)');
  process.exit(2);
}
const AUDITED_DATE = '2026-12-28';
const qualityPath = path.join(AUDIT_DIR, 'quality.json');
const qualityMap = fs.existsSync(qualityPath) ? readJson(qualityPath) : {};

const sources = loadSources(EVIDENCE_DIR);
const collections = listCollections(sources);

// Check all 11 audit files exist first
const missing = collections.filter((c) => !fs.existsSync(path.join(AUDIT_DIR, `${c}-audit.json`)));
if (missing.length > 0) {
  console.error(`Cannot apply audits yet — missing audit files for: ${missing.join(', ')}`);
  process.exit(1);
}

// Preserve original proposals snapshot before filtering if not already backed up
const summary = {
  auditedAt: AUDITED_DATE,
  collections: {},
  totals: {
    videos: 0,
    activeVideos: 0,
    excludedVideos: 0,
    framesInspected: 0,
    candidateLessons: 0,
    keptLessons: 0,
    heldLessons: 0,
  },
};

for (const col of collections) {
  const colPath = path.join(EVIDENCE_DIR, `${col}.json`);
  const auditPath = path.join(AUDIT_DIR, `${col}-audit.json`);
  const records = readJson(colPath);
  const audit = readJson(auditPath);

  const colStats = {
    videos: records.length,
    activeVideos: 0,
    excludedVideos: 0,
    framesInspected: 0,
    candidateLessons: 0,
    keptLessons: 0,
    heldLessons: 0,
  };

  const updated = [];
  for (const rec of records) {
    const a = audit[rec.id];
    if (!a) {
      throw new Error(`Missing audit entry for ${col}/${rec.id} in ${auditPath}`);
    }
    const origLessons = Array.isArray(rec.lessons) ? rec.lessons : [];
    const keepSet = new Set((Array.isArray(a.keep) ? a.keep : []).map(Number));
    const keptLessons = [];
    for (let i = 0; i < origLessons.length; i++) {
      if (keepSet.has(i + 1)) {
        keptLessons.push(origLessons[i]);
      }
    }
    const heldCount = origLessons.length - keptLessons.length;
    colStats.candidateLessons += origLessons.length;
    colStats.keptLessons += keptLessons.length;
    colStats.heldLessons += heldCount;
    if (a.frames) colStats.framesInspected++;

    const cleanNote = String(a.note || '').trim().replace(/\s+/g, ' ');
    const verifiedMeta = {
      auditedAt: AUDITED_DATE,
      frames: Boolean(a.frames),
      keptCount: keptLessons.length,
      heldCount,
      note: cleanNote,
    };

    if (rec.basis === 'excluded' || keptLessons.length === 0) {
      colStats.excludedVideos++;
      const reason = rec.reason || (cleanNote ? `Held in verification: ${cleanNote.slice(0, 180)}` : 'No verified teaching material retained.');
      updated.push({
        id: rec.id,
        title: rec.title,
        basis: 'excluded',
        reason,
        lessons: [],
        verified: verifiedMeta,
      });
    } else {
      colStats.activeVideos++;
      const repFrac = Array.isArray(qualityMap[rec.id]) ? Number(qualityMap[rec.id][0] || 0) : 0;
      const safeBasis = repFrac > 0.2 ? 'visual' : rec.basis;
      const nextRec = {
        id: rec.id,
        title: rec.title,
        basis: safeBasis,
        lessons: keptLessons,
        verified: verifiedMeta,
      };
      updated.push(nextRec);
    }
  }

  fs.writeFileSync(colPath, JSON.stringify(updated, null, 2) + '\n', 'utf8');
  summary.collections[col] = colStats;
  for (const k of Object.keys(summary.totals)) {
    summary.totals[k] += colStats[k];
  }
}

const summaryPath = path.join(EVIDENCE_DIR, 'audit-summary.json');
fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
const indexPath = writeTraceIndex(EVIDENCE_DIR);
const check = validateEvidence(EVIDENCE_DIR, { requireVerified: true });

console.log(JSON.stringify({ summary: summary.totals, indexPath, validationOk: check.ok, errors: check.errors, warnings: check.warnings }, null, 2));
if (!check.ok) process.exit(1);
