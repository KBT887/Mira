import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function hasPreview(file) {
  if (!file) return false;
  try {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    return Boolean(stat?.isFile() && stat.size > 0);
  } catch {
    return false;
  }
}

export function queryDesignLibrary(dbPath, tokens, { industry, category, preferSources = [], limit = 8 }) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const { totalEntries } = db.prepare('SELECT COUNT(*) AS totalEntries FROM designs').get();
    const entries = [];
    if (!tokens.length) return { totalEntries, entries };

    const fields = ['title', 'description', 'tags', 'url'];
    const match = '(' + fields.map(field => `LOWER(COALESCE(${field},'')) LIKE ? ESCAPE '\\'`).join(' OR ') + ')';
    const params = tokens.flatMap(token => fields.map(() => `%${token.replace(/[\\%_]/g, '\\$&')}%`));
    const score = tokens.map((_, i) => `CASE WHEN ${match} THEN ${i < 4 ? 3 : 1} ELSE 0 END`);
    if (preferSources.length) {
      score.push(`CASE WHEN source IN (${preferSources.map(() => '?').join(',')}) THEN 2 ELSE 0 END`);
    }
    const filters = ['(' + tokens.map(() => match).join(' OR ') + ')'];
    const args = [...params, ...preferSources, ...params];
    if (category) {
      filters.push('category = ?');
      args.push(category);
    } else if (industry !== 'brand') {
      filters.push("category != 'logo'");
    }

    const sql = `
      SELECT title, category, source, url, thumb_path, (${score.join(' + ')}) AS relevance
      FROM designs WHERE ${filters.join(' AND ')}
      ORDER BY relevance DESC, first_seen DESC
    `;
    const count = Number.isInteger(limit) ? Math.max(1, Math.min(limit, 30)) : 8;
    const folder = path.dirname(dbPath);
    // Defer missing previews only within a tied score. Stop as soon as the best slots are filled.
    const missing = [];
    for (const row of db.prepare(sql).iterate(...args)) {
      if (missing.length && missing[0].relevance !== row.relevance) {
        entries.push(...missing.splice(0));
        if (entries.length >= count) break;
      }
      const { thumb_path, ...entry } = row;
      entry.thumbPath = thumb_path ? path.resolve(folder, thumb_path) : null;
      entry.thumbExists = hasPreview(entry.thumbPath);
      if (entry.thumbExists) entries.push(entry);
      else if (missing.length < count - entries.length) missing.push(entry);
      if (entries.length >= count) break;
    }
    return { totalEntries, entries: entries.concat(missing).slice(0, count) };
  } finally {
    db.close();
  }
}
