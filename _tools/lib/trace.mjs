/**
 * Generates GitHub-browsable traceability index (01_evidence/INDEX.md)
 * so readers can inspect each video, its verification status,
 * kept vs held lesson counts, topic distribution, and direct YouTube links.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadAllEvidence, EVIDENCE_DIR } from './evidence.mjs';

export function buildTraceIndex(evidenceDir = EVIDENCE_DIR) {
  const { collections, videos } = loadAllEvidence(evidenceDir);

  let usable = 0;
  let excluded = 0;
  const basisCounts = { both: 0, visual: 0, limited: 0 };
  let totalKept = 0;
  let totalHeld = 0;
  const byTopic = {};
  const byCollection = new Map();

  for (const col of collections) {
    byCollection.set(col, { total: 0, usable: 0, excluded: 0, lessons: 0, held: 0, videos: [] });
  }

  for (const v of videos) {
    const c = byCollection.get(v.collection);
    c.total++;
    c.videos.push(v);
    if (v.basis === 'excluded') {
      excluded++;
      c.excluded++;
    } else {
      usable++;
      c.usable++;
    }
    if (v.verified) {
      if (v.basis !== 'excluded') basisCounts[v.basis]++;
      const held = Number(v.verified.heldCount || 0);
      totalHeld += held;
      c.held += held;
    }
    for (const l of v.lessons || []) {
      totalKept++;
      c.lessons++;
      byTopic[l.topic] = (byTopic[l.topic] || 0) + 1;
    }
  }

  const lines = [];
  lines.push('# Mira Evidence Traceability Index');
  lines.push('');
  lines.push('Each lesson links a decision and a check to an audited source. The basis describes the evidence available for the lesson. See the [Android study](android.md) for an example of visual review without captions.');
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push('| Metric | Count |');
  lines.push('| --- | ---: |');
  lines.push(`| Total retained video records | ${videos.length} |`);
  lines.push(`| Active teaching videos | ${usable} |`);
  lines.push(`| Captions and frames | ${basisCounts.both} |`);
  lines.push(`| Visual only | ${basisCounts.visual} |`);
  lines.push(`| Limited evidence | ${basisCounts.limited} |`);
  lines.push(`| Excluded / unusable videos (0 active lessons) | ${excluded} |`);
  lines.push(`| Active verified lessons | ${totalKept} |`);
  lines.push(`| Weak / unsupported candidate lessons held out | ${totalHeld} |`);
  lines.push('');
  lines.push('## Collections');
  lines.push('');
  lines.push('| Collection | Videos | Active | Excluded | Verified Lessons | Held Out | File |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | --- |');
  for (const col of collections) {
    const c = byCollection.get(col);
    lines.push(`| ${col} | ${c.total} | ${c.usable} | ${c.excluded} | ${c.lessons} | ${c.held} | [${col}.json](${col}.json) |`);
  }
  lines.push('');
  lines.push('## Topic Coverage');
  lines.push('');
  lines.push('| Topic | Active Lessons |');
  lines.push('| --- | ---: |');
  for (const [topic, count] of Object.entries(byTopic).sort((a, b) => b[1] - a[1])) {
    lines.push(`| ${topic} | ${count} |`);
  }
  lines.push('');
  lines.push(`## Full Video Ledger (All ${videos.length} Records)`);
  lines.push('');

  for (const col of collections) {
    const c = byCollection.get(col);
    lines.push(`### ${col} (${c.usable} active, ${c.excluded} excluded, ${c.lessons} lessons)`);
    lines.push('');
    lines.push('| ID | Title | Channel | Basis | Lessons | Audit |');
    lines.push('| --- | --- | --- | --- | ---: | --- |');
    for (const v of c.videos) {
      const url = v.source?.url || `https://www.youtube.com/watch?v=${v.id}`;
      const safeTitle = String(v.title || '').replace(/\|/g, '/').slice(0, 72);
      const safeChannel = String(v.source?.channel || '').replace(/\|/g, '/').slice(0, 28);
      const auditTag = v.verified
        ? (v.basis === 'excluded'
          ? `excluded (${(v.reason || '').replace(/\|/g, '/').slice(0, 48)})`
          : `verified${v.verified.frames ? ' + frames' : ''}${v.verified.heldCount ? `, ${v.verified.heldCount} held` : ''}`)
        : 'pending';
      lines.push(`| [${v.id}](${url}) | ${safeTitle} | ${safeChannel} | ${v.basis} | ${(v.lessons || []).length} | ${auditTag} |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function writeTraceIndex(evidenceDir = EVIDENCE_DIR) {
  const md = buildTraceIndex(evidenceDir);
  const outPath = path.join(evidenceDir, 'INDEX.md');
  fs.writeFileSync(outPath, md, 'utf8');
  return outPath;
}
