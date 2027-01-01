// Reads UI-library lists: a Markdown table (`| [site](url) | Type | Tech | Plain HTML? | Price | Licence |`)
// or bullets with links and bare domains. Only public site facts leave this module.
import fs from 'node:fs';

/** Dedupe key: host (no www) + path. '' for anything that is not a public http(s) URL. */
export function catalogKey(url) {
  const raw = String(url || '').trim();
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || u.username || u.password) return '';
    return u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const entry = (name, url, type, tech, plain, note = '', price = '', license = '') =>
  ({ name, url, type, tech, plainHtmlUsable: plain, plainHtmlNote: note, price, license });

function tableRows(lines) {
  return lines.flatMap((line) => {
    if (!line.startsWith('| [')) return [];
    const cols = line.split('|').slice(1, -1).map((c) => c.trim());
    const m = cols.length >= 6 && cols[0].match(/\[([^\]]+)\]\(([^)]+)\)/);
    return m ? [entry(m[1], m[2], cols[1], cols[2], /^yes\b/i.test(cols[3]), cols[3], cols[4], cols[5])] : [];
  });
}

// Bare domains, but not file names such as CLAUDE.md or Next.js.
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)|\b[a-z][a-z\d+.-]*:\/\/[^\s,;)"'<>`\]]+|(?<![\w@./\\:-])(?:[a-z\d-]+\.)+(?!(?:md|js|jsx|ts|tsx|json|css|html)\b)[a-z]{2,}\b(?:\/[^\s,;)"'<>`\]]*)?/gi;

function bulletRows(lines) {
  const rows = [];
  let type = '';
  for (const line of lines) {
    if (line.startsWith('## ')) type = line.slice(3).trim();
    const bullet = !/^unresolved/i.test(type) && line.match(/^\s*[-*+]\s+(.*)/);
    if (!bullet) continue;
    // Everything from the "where found" note onward is private provenance.
    const text = bullet[1].replace(/[,;][^,;]*(?:\.md\b|\b[A-Z]:[\\/]).*$/i, '');
    const found = new Map();
    for (const m of text.matchAll(LINK)) {
      const url = (m[2] || m[0]).replace(/[.:]+$/, '');
      const key = catalogKey(url);
      if (key && !found.has(key)) found.set(key, { label: m[1], url: /^https?:/i.test(url) ? url : `https://${url}` });
    }
    const plain = !/react[ -]only/i.test(text) && /plain (?:HTML|CSS\b(?! or Tailwind))|vanilla|framework-agnostic/i.test(text);
    for (const [key, { label, url }] of found) {
      const name = label || (found.size === 1 ? text.split(',')[0].trim() : key);
      rows.push(entry(name, url, type || 'Reference', text, plain));
    }
  }
  return rows;
}

/** `catalogPath`: one path, `a;b`, or an array. Problems go to `warnings`; never throws. */
export function parseUiCatalogMarkdown(catalogPath = process.env.MIRA_UI_LIBRARIES_PATH || '', warnings = []) {
  const seen = new Map();
  for (const file of [catalogPath].flat().flatMap((p) => String(p || '').split(';')).map((p) => p.trim()).filter(Boolean)) {
    let lines;
    try {
      lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
    } catch (error) {
      warnings.push(error.code === 'ENOENT'
        ? `UI catalogue not found: ${file}. Fix the path or MIRA_UI_LIBRARIES_PATH.`
        : `UI catalogue unreadable: ${file} (${error.code}). Point to a readable Markdown file.`);
      continue;
    }
    const table = tableRows(lines);
    const rows = (table.length ? table : bulletRows(lines)).filter((row) => catalogKey(row.url));
    if (!rows.length) warnings.push(`UI catalogue has no usable links: ${file}. Use a link table or bullet list.`);
    for (const row of rows) if (!seen.has(catalogKey(row.url))) seen.set(catalogKey(row.url), row);
  }
  return [...seen.values()];
}
