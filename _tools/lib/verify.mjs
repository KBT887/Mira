/**
 * Executable static & optional Playwright rendered verifier with SHA-256 hash-bound receipts.
 * Zero external npm dependencies (Playwright is dynamically imported ONLY when installed).
 * Pure Node ESM.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './browser.mjs';
import { inspectPage, stripResponsiveRules } from './render.mjs';
import { lintCopy } from './copy-tells.mjs';

export const SOURCE_EXTENSIONS = new Set([
  '.html', '.css', '.js', '.mjs', '.cjs', '.jsx', '.tsx', '.vue', '.svelte', '.swift', '.kt', '.dart',
]);

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const MARKUP_EXTS = new Set(['.html', '.jsx', '.tsx', '.vue', '.svelte']);
const MOBILE_EXTS = new Set(['.swift', '.kt', '.dart']);

const AI_PURPLE_HEX_RE = /#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5|9333ea)\b/gi;
const AI_PURPLE_TW_RE = /\b(?:(?:bg|text|from|via|to|border|ring|fill|stroke)-)?(?:indigo-500|purple-600|violet-500|indigo-600|purple-500|violet-600)\b/g;
const AI_PURPLE_MOBILE_RE = /\b(?:Colors\.deepPurple|Purple40|Purple80)\b/g;

const GRADIENT_CALL_RE = /(?:linear|radial|conic)-gradient\s*\(([^;{}()]+(?:\([^)]*\)[^;{}()]*)*)\)/gi;
const PURPLE_STOP_RE = /(?:#(?:6366f1|7c3aed|8b5cf6|a855f7|4f46e5|9333ea|6d28d9|5b21b6|c084fc|818cf8)\b|\b(?:purple|violet|indigo|blueviolet|mediumpurple|rebeccapurple)\b|rgb\(\s*(?:9[0-9]|1[0-7][0-9])\s*,\s*(?:4[0-9]|5[0-9]|6[0-9]|7[0-9]|8[0-9]|9[0-9]|10[0-9])\s*,\s*(?:2[0-5][0-9])\s*\))/i;
const BLUE_STOP_RE = /(?:#(?:3b82f6|2563eb|1d4ed8|1e40af|0284c7|0ea5e9|38bdf8|60a5fa|0070f3|0066ff|0055ff|1e90ff)\b|\b(?:blue|royalblue|dodgerblue|deepskyblue|skyblue)\b)/i;
const CYAN_STOP_RE = /(?:#(?:06b6d4|0891b2|22d3ee|67e8f9|14b8a6|0d9488|2dd4bf|00d4ff|00ffff|00e5ff)\b|\b(?:cyan|teal|aqua|turquoise|darkturquoise)\b)/i;

const PLACEHOLDER_URL_RE = /\b(?:https?:\/\/)?(?:picsum\.photos|via\.placeholder\.com|unsplash\.com\/random|source\.unsplash\.com|placehold\.co|dummyimage\.com)(?:\/[^\s"'`)]*)?/gi;

const BROWSER_VIEWPORTS = [
  { width: 320, height: 256, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 768, height: 1024, touch: true },
  { width: 1440, height: 900, touch: false },
];

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256String(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function blankPreservingNewlines(str) {
  return str.replace(/[^\r\n]/g, ' ');
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, blankPreservingNewlines);
}

function stripJsComments(code) {
  // Replace block and line comments without disturbing strings or line numbers.
  let out = '';
  let i = 0;
  let quote = null;
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < code.length) {
        out += code[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? code.length : end + 2;
      out += blankPreservingNewlines(code.slice(i, stop));
      i = stop;
      continue;
    }
    if (ch === '/' && next === '/') {
      const end = code.indexOf('\n', i + 2);
      const stop = end === -1 ? code.length : end;
      out += blankPreservingNewlines(code.slice(i, stop));
      i = stop;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

export function collectSourceFiles(targetDirOrFile) {
  const abs = path.resolve(targetDirOrFile);
  if (!fs.existsSync(abs)) {
    throw new Error(`Target does not exist: ${targetDirOrFile}`);
  }
  const stat = fs.statSync(abs);
  if (stat.isFile()) {
    const ext = path.extname(abs).toLowerCase();
    return {
      rootDir: path.dirname(abs),
      isDir: false,
      target: abs,
      entries: [{ absPath: abs, relPath: path.basename(abs), ext }],
    };
  }

  const entries = [];
  function walk(dir) {
    const items = fs.readdirSync(dir, { withFileTypes: true });
    items.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      if (item.isDirectory()) {
        walk(path.join(dir, item.name));
      } else if (item.isFile() || item.isSymbolicLink()) {
        const ext = path.extname(item.name).toLowerCase();
        const absPath = path.join(dir, item.name);
        entries.push({
          absPath,
          relPath: toPosix(path.relative(abs, absPath)),
          ext,
        });
      }
    }
  }
  walk(abs);
  entries.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return { rootDir: abs, isDir: true, target: abs, entries };
}

// Group direct declarations by selector within each nesting scope. A child
// selector or conditional rule must never leak its declarations into a parent.
function parseCssBlocks(css, baseLineOffset = 0) {
  const clean = stripCssComments(css).replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, blankPreservingNewlines);
  const blocks = [];
  const stack = [{ children: new Map() }];
  let segStart = 0;
  let parens = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '(') parens++;
    if (ch === ')' && parens) parens--;
    if (parens || !'{};'.includes(ch)) continue;
    const frame = stack.at(-1);
    const segment = clean.slice(segStart, i).trim();
    if (ch === '{') {
      let block = frame.children.get(segment);
      if (!block) {
        const line = baseLineOffset + lineNumberAt(clean, clean.indexOf(segment, segStart));
        block = { selector: segment, line, body: '' };
        frame.children.set(segment, block);
        blocks.push(block);
      }
      stack.push({ block, children: new Map() });
    } else if (frame.block) {
      if (segment) frame.block.body += segment + ';';
      if (ch === '}') stack.pop();
    }
    segStart = i + 1;
  }
  return blocks.filter(block => block.body);
}

function extractStyleTags(markup) {
  const out = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(markup)) !== null) {
    const contentOffset = m.index + m[0].indexOf('>') + 1;
    out.push({
      css: m[1],
      baseLineOffset: lineNumberAt(markup, contentOffset) - 1,
    });
  }
  return out;
}

function extractVisibleText(source, ext) {
  if (ext === '.html' || ext === '.vue' || ext === '.svelte') {
    // Preserve line positions while removing scripts, styles, comments, and HTML tag syntax.
    let s = source
      .replace(/<!--[\s\S]*?-->/g, blankPreservingNewlines)
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, blankPreservingNewlines)
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, blankPreservingNewlines);

    // Pull user-visible attribute copy onto its matching line before stripping tags.
    const attrLines = new Map();
    const attrRe = /\b(?:placeholder|alt|title|aria-label)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let am;
    while ((am = attrRe.exec(s)) !== null) {
      const val = (am[1] ?? am[2] ?? '').trim();
      if (!val) continue;
      const ln = lineNumberAt(s, am.index);
      attrLines.set(ln, `${attrLines.get(ln) || ''} ${val}`.trim());
    }

    s = s.replace(/<[^>]+>/g, blankPreservingNewlines);
    if (attrLines.size === 0) return s;

    const lines = s.split(/\r?\n/);
    for (const [ln, extra] of attrLines.entries()) {
      if (ln - 1 >= 0 && ln - 1 < lines.length) {
        lines[ln - 1] = `${lines[ln - 1]} ${extra}`;
      }
    }
    return lines.join('\n');
  }

  if (ext === '.jsx' || ext === '.tsx') {
    const noComments = stripJsComments(source);
    const lines = noComments.split(/\r?\n/);
    const visibleLines = lines.map(() => '');

    // Extract JSX text between tags: >text<
    const jsxTextRe = />([^<>{}]+)</g;
    let m;
    while ((m = jsxTextRe.exec(noComments)) !== null) {
      const seg = m[1];
      if (!seg.trim()) continue;
      const startLine = lineNumberAt(noComments, m.index + 1) - 1;
      const parts = seg.split(/\r?\n/);
      for (let k = 0; k < parts.length; k++) {
        if (startLine + k < visibleLines.length && parts[k].trim()) {
          visibleLines[startLine + k] = `${visibleLines[startLine + k]} ${parts[k].trim()}`.trim();
        }
      }
    }

    // Extract user-visible string props in JSX (placeholder, alt, title, label, etc.)
    const propRe = /\b(?:placeholder|alt|title|label|aria-label|heading|subtitle|description|cta|text)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*(?:"([^"]*)"|'([^']*)')\s*\})/gi;
    while ((m = propRe.exec(noComments)) !== null) {
      const val = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '').trim();
      if (!val) continue;
      const ln = lineNumberAt(noComments, m.index) - 1;
      if (ln >= 0 && ln < visibleLines.length) {
        visibleLines[ln] = `${visibleLines[ln]} ${val}`.trim();
      }
    }

    return visibleLines.join('\n');
  }

  if (MOBILE_EXTS.has(ext)) {
    const noComments = stripJsComments(source);
    const lines = noComments.split(/\r?\n/);
    const visibleLines = lines.map(() => '');
    const uiStrRe = /\b(?:Text|Label|Button|navigationTitle|hintText|labelText)\s*\(\s*(?:text\s*=\s*)?(?:"([^"\n]+)"|'([^'\n]+)')/g;
    let m;
    while ((m = uiStrRe.exec(noComments)) !== null) {
      const val = (m[1] ?? m[2] ?? '').trim();
      if (!val) continue;
      const ln = lineNumberAt(noComments, m.index) - 1;
      if (ln >= 0 && ln < visibleLines.length) {
        visibleLines[ln] = `${visibleLines[ln]} ${val}`.trim();
      }
    }
    return visibleLines.join('\n');
  }

  return '';
}

function parseLetterSpacingEm(valueStr) {
  const m = /(-?[0-9.]+)\s*(em|rem|px)\b/i.exec(valueStr);
  if (!m) return null;
  const num = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (!Number.isFinite(num)) return null;
  if (unit === 'em' || unit === 'rem') return num;
  if (unit === 'px') return num / 14;
  return null;
}

function isCardClassName(cls) {
  if (!cls) return false;
  // Explicit card classes, excluding structural wrappers/sub-parts like card-grid/card-body.
  if (/(?:^|\s)(?:[a-z0-9_-]*-)?(?:card|panel|bento-item|bento-tile|stat-tile|feature-tile)(?:\s|$)/i.test(cls)) {
    if (!/(?:^|\s)(?:card|panel)-(?:grid|list|row|wrap|wrapper|container|body|header|footer|title|content|actions|group|stack)(?:\s|$)/i.test(cls)) {
      return true;
    }
  }
  const hasRounded = /\brounded-(?:md|lg|xl|2xl|3xl)\b/.test(cls);
  const hasSurfaceEdge = /\bborder(?:\s|$|-(?:slate|gray|zinc|neutral|stone|white|black|primary|muted|\d))/.test(cls) || /\bshadow(?:-(?:sm|md|lg|xl|2xl))?\b/.test(cls);
  const hasSurfaceFillOrPad = /\bbg-(?:white|slate|gray|zinc|neutral|stone|card|surface)\b/.test(cls) || /\bp-(?:[4-9]|1[0-2])\b/.test(cls);
  return hasRounded && hasSurfaceEdge && hasSurfaceFillOrPad;
}

function isTintedSmallIconTile(cls) {
  if (!cls) return false;
  const smallSquare = /\b(?:w-(?:7|8|9|10|11|12)\b[\s\S]*\bh-(?:7|8|9|10|11|12)\b|\bh-(?:7|8|9|10|11|12)\b[\s\S]*\bw-(?:7|8|9|10|11|12)\b|\bsize-(?:7|8|9|10|11|12)\b)/.test(cls);
  const rounded = /\brounded(?:-(?:md|lg|xl|2xl|full))?\b/.test(cls);
  const tinted = /\bbg-(?:blue|indigo|purple|violet|emerald|teal|cyan|sky|amber|rose|pink|orange|green|slate|gray)-(?:50|100|200|400\/10|500\/10|500\/15|500\/20|600\/10)\b/.test(cls);
  if (smallSquare && rounded && tinted) return true;
  if (/\b(?:icon-tile|icon-box|icon-badge|feature-icon-box)\b/i.test(cls)) return true;
  return false;
}

function accentStripe(body) {
  const border = /\bborder-(?:left|inline-start)\s*:\s*(?:[3-6]px|0?\.(?:18|2|25|3)rem)\s+solid\b/i.exec(body);
  if (border) return border[0];
  const reversed = /\bborder-(?:left|inline-start)\s*:\s*solid\s+[3-6]px\b/i.exec(body);
  if (reversed) return reversed[0];
  const leftOnly = /\bborder-width\s*:\s*(?:0(?:px)?\s+){3}[3-6]px\b/i.exec(body);
  if (leftOnly && /\bborder(?:-style)?\s*:[^;]*\bsolid\b/i.test(body)) return leftOnly[0];
  const width = /\b(border-(?:left|inline-start))-width\s*:\s*[3-6]px\b/i.exec(body);
  if (width && new RegExp(width[1] + '-style\\s*:\\s*solid\\b', 'i').test(body)) return width[0];
  return /box-shadow\s*:\s*(?:[^;]*,\s*)?inset\s+[3-6]px\s+0(?:px)?(?:\s+0(?:px)?){0,2}\s+(?:#|[a-z])/i.exec(body)?.[0];
}

function scanCssContent(cssText, relPath, baseLineOffset, addFinding, projectSignals) {
  const clean = stripCssComments(cssText);

  if (/prefers-reduced-motion\s*:\s*reduce/i.test(clean)) {
    projectSignals.hasReducedMotion = true;
  }
  if (/@keyframes\b/i.test(clean) || /\btransition(?:-property)?\s*:(?!\s*none\b)/i.test(clean) || /\banimation(?:-name)?\s*:(?!\s*none\b)/i.test(clean)) {
    projectSignals.usesMotion = true;
    if (!projectSignals.firstMotionLocation) {
      const m = /@keyframes\b|\btransition(?:-property)?\s*:(?!\s*none\b)|\banimation(?:-name)?\s*:(?!\s*none\b)/i.exec(clean);
      projectSignals.firstMotionLocation = {
        file: relPath,
        line: baseLineOffset + (m ? lineNumberAt(clean, m.index) : 1),
      };
    }
  }

  // Fonts check
  const fontDeclRe = /font-family\s*:\s*([^;{}]+)/gi;
  let fm;
  while ((fm = fontDeclRe.exec(clean)) !== null) {
    const fams = fm[1]
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .filter((s) => s && !/^(?:sans-serif|serif|monospace|system-ui|ui-sans-serif|ui-serif|ui-monospace|-apple-system|BlinkMacSystemFont|Segoe UI|Roboto|Helvetica Neue|Arial|inherit|initial|var\()/i.test(s));
    for (const fam of fams) {
      projectSignals.fontFamilies.add(fam.toLowerCase());
      if (fam.toLowerCase() === 'inter' && !projectSignals.firstInterLocation) {
        projectSignals.firstInterLocation = {
          file: relPath,
          line: baseLineOffset + lineNumberAt(clean, fm.index),
        };
      }
    }
  }

  // Gradients: purple gradients & blue->cyan trust gradients
  GRADIENT_CALL_RE.lastIndex = 0;
  let gm;
  while ((gm = GRADIENT_CALL_RE.exec(clean)) !== null) {
    const args = gm[1];
    const line = baseLineOffset + lineNumberAt(clean, gm.index);
    if (BLUE_STOP_RE.test(args) && CYAN_STOP_RE.test(args)) {
      addFinding({
        file: relPath,
        rule: 'blue_cyan_trust_gradient',
        severity: 'error',
        line,
        match: gm[0].slice(0, 90),
        detail: 'Blue-to-cyan AI trust gradient detected; derive color from the subject rather than stock SaaS gradients.',
      });
    } else if (PURPLE_STOP_RE.test(args)) {
      addFinding({
        file: relPath,
        rule: 'purple_gradient_slop',
        severity: 'error',
        line,
        match: gm[0].slice(0, 90),
        detail: 'AI purple/indigo gradient slop detected; replace with intentional subject-derived palette.',
      });
    }
  }

  // Standalone AI purple hex defaults
  AI_PURPLE_HEX_RE.lastIndex = 0;
  let pm;
  while ((pm = AI_PURPLE_HEX_RE.exec(clean)) !== null) {
    addFinding({
      file: relPath,
      rule: 'ai_purple_default',
      severity: 'error',
      line: baseLineOffset + lineNumberAt(clean, pm.index),
      match: pm[0],
      detail: 'AI default purple/indigo hex detected; choose colors grounded in the real product or brand world.',
    });
  }

  // Backdrop blur glassmorphism
  const blurRe = /(?:-webkit-)?backdrop-filter\s*:\s*[^;{}]*blur\s*\(/gi;
  let bm;
  while ((bm = blurRe.exec(clean)) !== null) {
    addFinding({
      file: relPath,
      rule: 'glassmorphism_habit',
      severity: 'error',
      line: baseLineOffset + lineNumberAt(clean, bm.index),
      match: bm[0].trim(),
      detail: 'Habitual backdrop-filter blur glassmorphism detected; use crisp solid or stepped surfaces.',
    });
  }

  // transition: all
  const transAllRe = /transition(?:-property)?\s*:\s*all\b/gi;
  let tm;
  while ((tm = transAllRe.exec(clean)) !== null) {
    addFinding({
      file: relPath,
      rule: 'transition_all',
      severity: 'error',
      line: baseLineOffset + lineNumberAt(clean, tm.index),
      match: tm[0].trim(),
      detail: 'transition: all animates layout properties unpredictably; transition only transform and opacity.',
    });
  }

  // Pulsing keyframes
  const pulseKfRe = /@keyframes\s+(?:pulse|ping|status-pulse|dot-pulse)\b/gi;
  let kfm;
  while ((kfm = pulseKfRe.exec(clean)) !== null) {
    addFinding({
      file: relPath,
      rule: 'pulsing_status_dot',
      severity: 'error',
      line: baseLineOffset + lineNumberAt(clean, kfm.index),
      match: kfm[0].trim(),
      detail: 'Decorative pulsing/pinging status animation detected; remove decorative status-dot motion.',
    });
  }

  // Block-level CSS checks
  const blocks = parseCssBlocks(cssText, baseLineOffset);
  for (const blk of blocks) {
    const sel = blk.selector.trim();
    const body = blk.body;

    for (const color of body.matchAll(/#(?:f4f1ea|d97757)\b/gi)) {
      projectSignals.palette.set(color[0].toLowerCase(), { file: relPath, line: blk.line });
    }
    const simpleClass = /^\.([\w-]+)$/.exec(sel)?.[1];
    const spacing = [...body.matchAll(/letter-spacing\s*:\s*([^;]+)/gi)].at(-1)?.[1];
    if (spacing && parseLetterSpacingEm(spacing) > 0.03) {
      const upper = /text-transform\s*:\s*uppercase\b|font-variant\s*:\s*(?:all-)?small-caps\b/i.test(body);
      if (upper || simpleClass) projectSignals.tracked.push({ upper, simpleClass, file: relPath, line: blk.line, match: sel.slice(0, 48) });
    }

    // Raw 100vh without 100svh / 100dvh fallback in same block
    const vhMatch = /(?:min-|max-)?height\s*:\s*100vh\b/i.exec(body);
    if (vhMatch && !/100(?:svh|dvh)\b/i.test(body)) {
      addFinding({
        file: relPath,
        rule: 'raw_vh_viewport_bug',
        severity: 'error',
        line: blk.line,
        match: vhMatch[0],
        detail: 'Raw 100vh causes iOS mobile Safari address-bar jumps; use 100svh or 100dvh.',
      });
    }

    // Side-tab accent borders on cards (exclude pure blockquote selectors)
    const sideTabMatch = accentStripe(body);
    if (sideTabMatch && !/^blockquote\b/i.test(sel)) {
      addFinding({
        file: relPath,
        rule: 'side_tab_accent_border',
        severity: 'error',
        line: blk.line,
        match: `${sel.slice(0, 40)} { ${sideTabMatch} }`,
        detail: 'Side-tab left accent stripe on a card/box is an AI dashboard tell; remove the accent bar.',
      });
    }

    // Nested card-in-card CSS rule
    if (/\.(?:card|panel)\b[^,{]*\s(?:>\s*)?\.(?:card|panel)\b/i.test(sel)) {
      addFinding({
        file: relPath,
        rule: 'nested_card_in_card',
        severity: 'error',
        line: blk.line,
        match: sel.slice(0, 70),
        detail: 'Nested card-in-card selector detected; flatten hierarchy with spacing and typography.',
      });
    }

    // Track 2026 slop signals: white card + tinted small icon tile
    if (/\.(?:card|tile|panel|feature)\b/i.test(sel) && /background(?:-color)?\s*:\s*(?:#fff(?:fff)?|white|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(body)) {
      projectSignals.hasWhiteCard = true;
    }
    if (/border-radius\s*:/i.test(body) && /background(?:-color)?\s*:/i.test(body)) {
      const loc = { file: relPath, line: blk.line, match: sel.slice(0, 50) };
      if (/\.(?:icon-tile|icon-box|icon-badge|feature-icon)\b/i.test(sel)) projectSignals.tintedIconTileLocations.push(loc);
      else if (simpleClass) projectSignals.roundedFills.set(simpleClass, loc);
    }
  }
}

function scanMarkupContent(raw, relPath, ext, addFinding, projectSignals) {
  const clean = (ext === '.jsx' || ext === '.tsx')
    ? stripJsComments(raw)
    : raw.replace(/<!--[\s\S]*?-->/g, blankPreservingNewlines);

  // Google Fonts Inter link check
  const gfInterRe = /fonts\.googleapis\.com\/css2?\?[^"'>\s]*family=([^"'>\s]+)/gi;
  let gfm;
  while ((gfm = gfInterRe.exec(clean)) !== null) {
    const query = gfm[0];
    const famMatches = [...query.matchAll(/family=([A-Za-z0-9+]+)/gi)].map((x) => x[1].replace(/\+/g, ' ').toLowerCase());
    for (const f of famMatches) {
      projectSignals.fontFamilies.add(f);
      if (f === 'inter' && !projectSignals.firstInterLocation) {
        projectSignals.firstInterLocation = { file: relPath, line: lineNumberAt(clean, gfm.index) };
      }
    }
  }

  // Tailwind reduced-motion check
  if (/\bmotion-reduce:/.test(clean)) {
    projectSignals.hasReducedMotion = true;
  }
  if (/\b(?:transition(?:-(?:all|colors|opacity|shadow|transform))?|animate-(?:bounce|spin|pulse|ping))\b/.test(clean)) {
    projectSignals.usesMotion = true;
    if (!projectSignals.firstMotionLocation) {
      const m = /\b(?:transition(?:-(?:all|colors|opacity|shadow|transform))?|animate-(?:bounce|spin|pulse|ping))\b/.exec(clean);
      projectSignals.firstMotionLocation = { file: relPath, line: m ? lineNumberAt(clean, m.index) : 1 };
    }
  }

  // Extract inline <style> blocks
  if (ext === '.html' || ext === '.vue' || ext === '.svelte') {
    for (const st of extractStyleTags(raw)) {
      scanCssContent(st.css, relPath, st.baseLineOffset, addFinding, projectSignals);
    }
  }

  // Scan inline style="..." attributes
  const inlineStyleRe = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let ism;
  while ((ism = inlineStyleRe.exec(clean)) !== null) {
    const styleVal = ism[1] ?? ism[2] ?? '';
    const line = lineNumberAt(clean, ism.index);
    scanCssContent(`inline-element { ${styleVal} }`, relPath, line - 1, addFinding, projectSignals);
  }

  // Scan class / className attributes for Tailwind & utility slop
  const classAttrRe = /\b(?:class|className)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*`([^`]*)`\s*\})/g;
  let cm;
  while ((cm = classAttrRe.exec(clean)) !== null) {
    const cls = cm[1] ?? cm[2] ?? cm[3] ?? '';
    const line = lineNumberAt(clean, cm.index);

    // Tracked uppercase eyebrow in Tailwind
    const tracking = /\btracking-\[([\d.]+em)\]/.exec(cls)?.[1];
    if (/\buppercase\b/.test(cls) && (/\btracking-(?:wider|widest)\b/.test(cls) || parseLetterSpacingEm(tracking) > 0.03)) {
      const smallOrLabel = /\btext-(?:xs|sm|\[(?:1[0-4]|[0-9])px\])\b/.test(cls) || /\b(?:eyebrow|kicker|overline|label|badge|pill)\b/i.test(cls) || /\btracking-widest\b/.test(cls);
      if (smallOrLabel) {
        addFinding({
          file: relPath,
          rule: 'tracked_caps_eyebrows',
          severity: 'error',
          line,
          match: cls.slice(0, 80),
          detail: 'Tailwind tracked uppercase eyebrow/label detected; remove small spaced-out caps labels.',
        });
      }
    }

    // AI purple Tailwind utilities
    AI_PURPLE_TW_RE.lastIndex = 0;
    const twPurple = AI_PURPLE_TW_RE.exec(cls);
    if (twPurple) {
      addFinding({
        file: relPath,
        rule: 'ai_purple_default',
        severity: 'error',
        line,
        match: twPurple[0],
        detail: 'Default Tailwind indigo/purple/violet accent detected; replace with brand-grounded color.',
      });
    }

    // Tailwind blue->cyan trust gradient
    if ((/\bfrom-(?:blue|sky)-\d+\b/.test(cls) && /\bto-(?:cyan|teal)-\d+\b/.test(cls)) ||
        (/\bfrom-(?:cyan|teal)-\d+\b/.test(cls) && /\bto-(?:blue|sky)-\d+\b/.test(cls))) {
      addFinding({
        file: relPath,
        rule: 'blue_cyan_trust_gradient',
        severity: 'error',
        line,
        match: cls.slice(0, 80),
        detail: 'Tailwind blue-to-cyan trust gradient detected.',
      });
    }

    // Tailwind purple gradient
    if (/\b(?:from|via|to)-(?:purple|violet|indigo|fuchsia)-\d+\b/.test(cls) && /\bbg-(?:gradient|linear)-to-/.test(cls)) {
      addFinding({
        file: relPath,
        rule: 'purple_gradient_slop',
        severity: 'error',
        line,
        match: cls.slice(0, 80),
        detail: 'Tailwind purple/indigo gradient detected.',
      });
    }

    // Glassmorphism backdrop-blur
    const twBlur = /\bbackdrop-blur(?:-(?:xs|sm|md|lg|xl|2xl|3xl))?\b/.exec(cls);
    if (twBlur) {
      addFinding({
        file: relPath,
        rule: 'glassmorphism_habit',
        severity: 'error',
        line,
        match: twBlur[0],
        detail: 'Tailwind backdrop-blur glassmorphism detected.',
      });
    }

    // Pulsing status dots
    const twPulse = /\banimate-(?:pulse|ping)\b/.exec(cls);
    if (twPulse) {
      addFinding({
        file: relPath,
        rule: 'pulsing_status_dot',
        severity: 'error',
        line,
        match: twPulse[0],
        detail: 'Decorative animate-pulse / animate-ping status animation detected.',
      });
    }

    // transition-all
    if (/\btransition-all\b/.test(cls)) {
      addFinding({
        file: relPath,
        rule: 'transition_all',
        severity: 'error',
        line,
        match: 'transition-all',
        detail: 'Tailwind transition-all detected; transition only transform/opacity.',
      });
    }

    // Raw h-screen / min-h-screen
    const hScreen = /\b(?:min-|max-)?h-screen\b/.exec(cls);
    if (hScreen) {
      addFinding({
        file: relPath,
        rule: 'raw_vh_viewport_bug',
        severity: 'error',
        line,
        match: hScreen[0],
        detail: 'Raw h-screen (100vh) jumps on mobile iOS Safari; use h-svh / h-dvh / min-h-dvh.',
      });
    }

    // Side-tab border-l-3/4/etc.
    const sideTabTw = /\bborder-[ls]-(?:[3-8]|\[[3-8]px\])(?=\s|$)/.exec(cls);
    if (sideTabTw) {
      // Check enclosing tag isn't <blockquote>
      const tagStart = clean.lastIndexOf('<', cm.index);
      const tagSlice = tagStart >= 0 ? clean.slice(tagStart, tagStart + 18) : '';
      if (!/^<blockquote\b/i.test(tagSlice)) {
        addFinding({
          file: relPath,
          rule: 'side_tab_accent_border',
          severity: 'error',
          line,
          match: sideTabTw[0],
          detail: 'Side-tab left accent border on card/box detected.',
        });
      }
    }

    // 2026 default slop signals: white card + tinted icon tile
    if (/\bbg-white\b/.test(cls) && isCardClassName(cls)) {
      projectSignals.hasWhiteCard = true;
    }
    if (isTintedSmallIconTile(cls)) {
      projectSignals.tintedIconTileLocations.push({ file: relPath, line, match: cls.slice(0, 70) });
    }
  }

  // Decorative 01 / 02 / 03 section index labels
  const decNumRe = /<(span|div|p|small|em|dt|strong|h[2-6])\b([^>]*)>\s*(0[1-9])(?:\s*[./—–-])?\s*<\/\1>/gi;
  const decHits = [];
  let dm;
  while ((dm = decNumRe.exec(clean)) !== null) {
    const attrs = dm[2] || '';
    const num = dm[3];
    const line = lineNumberAt(clean, dm.index);
    const hasIndexHint = /\b(?:num|number|index|step|eyebrow|kicker|section|badge|label|counter|mono)\b/i.test(attrs);
    const afterSlice = clean.slice(dm.index + dm[0].length, dm.index + dm[0].length + 140);
    const beforeHeading = /^\s*(?:<\/[^>]+>\s*)*<h[1-4]\b/i.test(afterSlice);
    decHits.push({ num, line, match: dm[0].slice(0, 60), strong: hasIndexHint || beforeHeading });
  }
  const distinctNums = new Set(decHits.map((h) => h.num));
  for (const h of decHits) {
    if (h.strong || distinctNums.size >= 2) {
      addFinding({
        file: relPath,
        rule: 'decorative_section_numbers',
        severity: 'error',
        line: h.line,
        match: h.match,
        detail: 'Decorative zero-padded section index label ("01", "02", "03") detected; remove template numbering.',
      });
    }
  }

  // Nested card-in-card detection via lightweight tag stack
  const tagScanRe = /<(\/?)([A-Za-z][A-Za-z0-9-]*)([^>]*?)(\/?)>/g;
  const noScriptStyle = clean
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, blankPreservingNewlines)
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, blankPreservingNewlines);
  const stack = [];
  let tg;
  while ((tg = tagScanRe.exec(noScriptStyle)) !== null) {
    const isClose = tg[1] === '/';
    const tagName = tg[2].toLowerCase();
    const attrs = tg[3] || '';
    const isSelfClosing = tg[4] === '/' || VOID_HTML_TAGS.has(tagName);
    if (isClose) {
      for (let s = stack.length - 1; s >= 0; s--) {
        if (stack[s].tagName === tagName) {
          stack.length = s;
          break;
        }
      }
      continue;
    }
    const clsM = /\b(?:class|className)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*`([^`]*)`\s*\}|([^\s"'<>]+))/.exec(attrs);
    const cls = clsM ? (clsM[1] ?? clsM[2] ?? clsM[3] ?? clsM[4] ?? '') : '';
    if (cls && /^(?:i|svg)$/.test(tagName)) {
      for (const name of cls.split(/\s+/)) projectSignals.iconClasses.add(name);
    }
    if (cls && /^(?:p|small|span|label)$/.test(tagName)) {
      const label = noScriptStyle.slice(tagScanRe.lastIndex, tagScanRe.lastIndex + 80).split('<')[0].trim();
      if (/^[A-Z][A-Z\d &/-]{2,48}$/.test(label) && /[A-Z].*[A-Z]/.test(label)) {
        for (const name of cls.split(/\s+/)) projectSignals.upperClasses.add(name);
      }
    }
    const isCard = isCardClassName(cls);
    if (isCard && stack.some((item) => item.isCard)) {
      addFinding({
        file: relPath,
        rule: 'nested_card_in_card',
        severity: 'error',
        line: lineNumberAt(noScriptStyle, tg.index),
        match: `<${tagName} class="${cls.slice(0, 60)}">`,
        detail: 'Nested card-in-card layout detected; flatten nested boxes into clean spacing and dividers.',
      });
    }
    if (!isSelfClosing) {
      stack.push({ tagName, isCard });
    }
  }

  // Fake / placebo forms
  if (/<form\b/i.test(clean)) {
    // 1. Inline onsubmit calling alert(...) or bare preventDefault() with no real handler
    const inlineSubmitRe = /\bon[Ss]ubmit\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([\s\S]{1,400}?)\})/g;
    let fsm;
    while ((fsm = inlineSubmitRe.exec(clean)) !== null) {
      const handler = fsm[1] ?? fsm[2] ?? fsm[3] ?? '';
      const line = lineNumberAt(clean, fsm.index);
      const hasAlert = /\balert\s*\(/i.test(handler);
      const hasPrevent = /preventDefault\s*\(/i.test(handler);
      const hasRealWork = /\b(?:fetch|XMLHttpRequest|sendBeacon|axios|dispatch|set[A-Z]\w*|submit)\s*\(/i.test(handler)
        || /\b[a-z][A-Za-z0-9_]*Submit\s*\(/.test(handler)
        || /\bhandle[A-Z]\w*\s*\(/.test(handler);
      if (hasAlert || (hasPrevent && !hasRealWork)) {
        addFinding({
          file: relPath,
          rule: 'placebo_form',
          severity: 'error',
          line,
          match: fsm[0].slice(0, 80),
          detail: 'Fake/placebo form submit handler (uses alert() or empty preventDefault() without real submission or state update).',
        });
      }
    }

    // 2. Script blocks or JS event listeners attached to form submit calling alert() or bare preventDefault()
    const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
    let sm;
    while ((sm = scriptRe.exec(raw)) !== null) {
      const body = stripJsComments(sm[1]);
      const baseLine = lineNumberAt(raw, sm.index + sm[0].indexOf('>') + 1) - 1;
      checkPlaceboSubmitInScript(body, relPath, baseLine, addFinding);
    }
    if (ext === '.jsx' || ext === '.tsx') {
      checkPlaceboSubmitInScript(clean, relPath, 0, addFinding);
    }
  }
}

function checkPlaceboSubmitInScript(code, relPath, baseLine, addFinding) {
  const submitListenerRe = /(?:addEventListener\s*\(\s*['"]submit['"]|onsubmit\s*=|function\s+handle\w*Submit\b|const\s+handle\w*Submit\s*=)[\s\S]{0,600}/gi;
  let m;
  while ((m = submitListenerRe.exec(code)) !== null) {
    const snippet = m[0];
    const line = baseLine + lineNumberAt(code, m.index);
    const hasAlert = /\balert\s*\(/.test(snippet);
    const hasPrevent = /preventDefault\s*\(/.test(snippet);
    const hasRealTransport = /\b(?:fetch|XMLHttpRequest|sendBeacon|axios)\b|\.submit\s*\(/.test(snippet);
    const hasStateOrDomUpdate = /\bset[A-Z]\w*\s*\(|\bdispatch\s*\(|\.(?:textContent|innerHTML|innerText|value|classList|appendChild|insertAdjacentHTML)\b/.test(snippet);
    const hasFakeSuccessText = /\b(?:sent|reserved|booked|subscribed|thank\s+you|message\s+received)\b/i.test(snippet);

    if (hasAlert) {
      addFinding({
        file: relPath,
        rule: 'placebo_form',
        severity: 'error',
        line,
        match: snippet.split(/\r?\n/)[0].trim().slice(0, 80),
        detail: 'Form submit handler uses alert() as a placebo response instead of real submission/state feedback.',
      });
    } else if (hasPrevent && !hasRealTransport && !hasStateOrDomUpdate) {
      addFinding({
        file: relPath,
        rule: 'placebo_form',
        severity: 'error',
        line,
        match: snippet.split(/\r?\n/)[0].trim().slice(0, 80),
        detail: 'Form submit handler calls preventDefault() without any real network submission or state update.',
      });
    } else if (hasPrevent && !hasRealTransport && hasFakeSuccessText) {
      addFinding({
        file: relPath,
        rule: 'placebo_form',
        severity: 'error',
        line,
        match: snippet.split(/\r?\n/)[0].trim().slice(0, 80),
        detail: 'Fake form submission prints a confirmation string without fetch/XHR/submit transport.',
      });
    }
  }
}

function scanMobileContent(raw, relPath, ext, addFinding) {
  const clean = stripJsComments(raw);
  AI_PURPLE_MOBILE_RE.lastIndex = 0;
  let pm;
  while ((pm = AI_PURPLE_MOBILE_RE.exec(clean)) !== null) {
    addFinding({
      file: relPath,
      rule: 'ai_purple_default',
      severity: 'error',
      line: lineNumberAt(clean, pm.index),
      match: pm[0],
      detail: 'Template default purple theme color detected in mobile source.',
    });
  }
  // SwiftUI tracked uppercase label
  if (ext === '.swift' && /\.textCase\s*\(\s*\.uppercase\s*\)/.test(clean) && /\.tracking\s*\(\s*(?:[1-9]|[0-9]+\.[0-9]+)/.test(clean)) {
    const m = /\.textCase\s*\(\s*\.uppercase\s*\)/.exec(clean);
    addFinding({
      file: relPath,
      rule: 'tracked_caps_eyebrows',
      severity: 'error',
      line: m ? lineNumberAt(clean, m.index) : 1,
      match: '.textCase(.uppercase) + .tracking(...)',
      detail: 'Tracked uppercase eyebrow label detected in SwiftUI view.',
    });
  }
}

function computeReceiptSha256(result) {
  const { receiptSha256, ...canonical } = result;
  return sha256String(JSON.stringify(canonical));
}

/**
 * Zero-dependency static analyzer over HTML/CSS/JS/JSX/TSX/Vue/Svelte/Swift/Kt/Dart.
 */
export function verifyStatic(targetDirOrFile, opts = {}) {
  const collected = collectSourceFiles(targetDirOrFile);
  const files = [];
  const staticFindings = [];
  const copyFindings = [];
  const seenStatic = new Set();

  function addFinding(finding) {
    const key = `${finding.file}|${finding.rule}|${finding.line}|${finding.match}`;
    if (seenStatic.has(key)) return;
    seenStatic.add(key);
    staticFindings.push(finding);
  }

  const projectSignals = {
    usesMotion: false,
    hasReducedMotion: false,
    firstMotionLocation: null,
    fontFamilies: new Set(),
    firstInterLocation: null,
    hasWhiteCard: false,
    tintedIconTileLocations: [],
    palette: new Map(),
    tracked: [],
    upperClasses: new Set(),
    roundedFills: new Map(),
    iconClasses: new Set(),
  };

  for (const entry of collected.entries) {
    const buf = fs.readFileSync(entry.absPath);
    const sha256 = sha256Buffer(buf);
    files.push({ path: entry.relPath, sha256 });

    if (!SOURCE_EXTENSIONS.has(entry.ext)) continue;
    const text = buf.toString('utf8');

    // Placeholder stock URLs across all source files
    PLACEHOLDER_URL_RE.lastIndex = 0;
    let um;
    while ((um = PLACEHOLDER_URL_RE.exec(text)) !== null) {
      addFinding({
        file: entry.relPath,
        rule: 'placeholder_image_url',
        severity: 'error',
        line: lineNumberAt(text, um.index),
        match: um[0],
        detail: 'Placeholder image service URL (picsum/via.placeholder/unsplash random) detected; use real subject imagery.',
      });
    }

    if (entry.ext === '.css') {
      scanCssContent(text, entry.relPath, 0, addFinding, projectSignals);
    } else if (MARKUP_EXTS.has(entry.ext)) {
      scanMarkupContent(text, entry.relPath, entry.ext, addFinding, projectSignals);
    } else if (['.js', '.mjs', '.cjs'].includes(entry.ext)) {
      const noComments = stripJsComments(text);
      checkPlaceboSubmitInScript(noComments, entry.relPath, 0, addFinding);
      // Also check Tailwind / purple defaults in JS render templates
      AI_PURPLE_HEX_RE.lastIndex = 0;
      let pm;
      while ((pm = AI_PURPLE_HEX_RE.exec(noComments)) !== null) {
        addFinding({
          file: entry.relPath,
          rule: 'ai_purple_default',
          severity: 'error',
          line: lineNumberAt(noComments, pm.index),
          match: pm[0],
          detail: 'AI default purple/indigo hex detected.',
        });
      }
      if (/\b(?:min-|max-)?h-screen\b/.test(noComments)) {
        const hm = /\b(?:min-|max-)?h-screen\b/.exec(noComments);
        addFinding({
          file: entry.relPath,
          rule: 'raw_vh_viewport_bug',
          severity: 'error',
          line: lineNumberAt(noComments, hm.index),
          match: hm[0],
          detail: 'Raw h-screen (100vh) detected; use h-svh or h-dvh.',
        });
      }
    } else if (MOBILE_EXTS.has(entry.ext)) {
      scanMobileContent(text, entry.relPath, entry.ext, addFinding);
    }

    // Run copy-tells linter on user-visible text
    if (MARKUP_EXTS.has(entry.ext) || MOBILE_EXTS.has(entry.ext)) {
      const visible = extractVisibleText(text, entry.ext);
      const copyRes = lintCopy(visible, { filename: entry.relPath });
      for (const f of copyRes.findings) {
        copyFindings.push(f);
      }
    }
  }

  if (projectSignals.palette.size === 2) {
    addFinding({ ...projectSignals.palette.get('#d97757'), rule: 'cream_terracotta_default', severity: 'error',
      match: '#F4F1EA + #D97757', detail: 'Default cream and terracotta pairing. Derive the palette from the subject.' });
  }
  for (const { upper, simpleClass, ...loc } of projectSignals.tracked) {
    if (upper || projectSignals.upperClasses.has(simpleClass)) {
      addFinding({ ...loc, rule: 'tracked_caps_eyebrows', severity: 'error',
        detail: 'Uppercase label with letter spacing above 0.03em.' });
    }
  }
  for (const name of projectSignals.iconClasses) {
    const loc = projectSignals.roundedFills.get(name);
    if (loc) projectSignals.tintedIconTileLocations.push(loc);
  }

  // Project-wide checks: missing prefers-reduced-motion
  if (projectSignals.usesMotion && !projectSignals.hasReducedMotion && projectSignals.firstMotionLocation) {
    addFinding({
      file: projectSignals.firstMotionLocation.file,
      rule: 'missing_reduced_motion',
      severity: 'error',
      line: projectSignals.firstMotionLocation.line,
      match: '@keyframes / transition without prefers-reduced-motion',
      detail: 'Animations or transitions are used without a @media (prefers-reduced-motion: reduce) or motion-reduce: fallback.',
    });
  }

  // Project-wide check: 2026 default slop (white card + tinted icon tile + Inter monoculture)
  const isInterMonoculture = projectSignals.fontFamilies.size === 1 && projectSignals.fontFamilies.has('inter');
  if (isInterMonoculture && projectSignals.hasWhiteCard && projectSignals.tintedIconTileLocations.length > 0) {
    const loc = projectSignals.tintedIconTileLocations[0];
    addFinding({
      file: loc.file,
      rule: 'new_2026_default_slop',
      severity: 'error',
      line: loc.line,
      match: 'white card + tinted icon tile + Inter monoculture',
      detail: '2026 default AI SaaS template combo detected (white card + tinted square icon tile + Inter-only typography).',
    });
  } else {
    if (isInterMonoculture && projectSignals.firstInterLocation) {
      addFinding({
        file: projectSignals.firstInterLocation.file,
        rule: 'inter_monoculture',
        severity: 'warn',
        line: projectSignals.firstInterLocation.line,
        match: 'Inter (sole font family)',
        detail: 'Inter font monoculture detected; pair with an intentional niche-matched display or editorial typeface.',
      });
    }
    if (projectSignals.hasWhiteCard && projectSignals.tintedIconTileLocations.length > 0) {
      const loc = projectSignals.tintedIconTileLocations[0];
      addFinding({
        file: loc.file,
        rule: 'tinted_icon_tile_card',
        severity: 'error',
        line: loc.line,
        match: loc.match,
        detail: 'White card paired with a tinted small square icon tile is a 2026 AI template cliché.',
      });
    }
  }

  const staticErrors = staticFindings.filter((f) => f.severity === 'error').length;
  const staticWarnings = staticFindings.filter((f) => f.severity === 'warn').length;
  const copyErrors = copyFindings.filter((f) => f.severity === 'error').length;
  const copyWarnings = copyFindings.filter((f) => f.severity === 'warn').length;
  const ok = files.length > 0 && staticErrors === 0 && copyErrors === 0;

  const browser = { browserStatus: 'skipped', reason: 'Static analysis only' };
  const result = {
    ok,
    mode: 'static',
    target: collected.target,
    verifiedAt: new Date().toISOString(),
    files,
    staticFindings,
    copyFindings,
    browser,
    summary: {
      filesChecked: files.length,
      staticErrors,
      staticWarnings,
      copyErrors,
      copyWarnings,
      browserStatus: browser.browserStatus,
    },
    receiptSha256: '',
  };
  result.receiptSha256 = computeReceiptSha256(result);
  return result;
}

function resolveBrowserUrl(targetUrlOrFile) {
  if (/^https?:\/\//i.test(targetUrlOrFile) || /^file:\/\//i.test(targetUrlOrFile)) {
    return targetUrlOrFile;
  }
  const abs = path.resolve(targetUrlOrFile);
  if (!fs.existsSync(abs)) {
    throw new Error(`Render target does not exist: ${targetUrlOrFile}`);
  }
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    const idx = path.join(abs, 'index.html');
    if (!fs.existsSync(idx)) {
      return null;
    }
    return pathToFileURL(idx).href;
  }
  return pathToFileURL(abs).href;
}

function resolveSchemes(scheme) {
  if (scheme === undefined || scheme === null || scheme === '' || scheme === 'both') return ['light', 'dark'];
  if (scheme === 'light' || scheme === 'dark') return [scheme];
  throw new Error(`Invalid scheme "${String(scheme)}". Expected "light", "dark", or "both".`);
}

// The original files may already have changed. Compare against the saved measurements.
function readBaseline(file, requestedSchemes) {
  const receipt = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!receipt.ok || receipt.receiptSha256 !== computeReceiptSha256(receipt) ||
      receipt.browser?.browserStatus !== 'passed' || !['full','rendered'].includes(receipt.mode))
    throw new Error('Expected a passing browser baseline with its original receipt digest.');
  for (const scheme of requestedSchemes) {
    for (const {width} of BROWSER_VIEWPORTS) {
      if (!Array.isArray(receipt.browser.schemes?.[scheme]?.[width]?.wiring))
        throw new Error('Missing baseline controls at ' + width + 'px' +
          (requestedSchemes.length === 1 ? ` (${scheme})` : '') + '.');
    }
  }
  return receipt;
}

function checkWiring(before, after, issues) {
  const available = new Map();
  for (const row of after) {
    const key = JSON.stringify(row);
    available.set(key, (available.get(key) || 0) + 1);
  }
  for (const row of before) {
    const key = JSON.stringify(row);
    if (available.get(key)) available.set(key, available.get(key) - 1);
    else issues.push(['wiring_regression', 'Missing or changed control: ' + key]);
  }
}

export async function verifyRendered(targetUrlOrFile, opts = {}) {
  const requestedSchemes = resolveSchemes(opts.scheme);
  // Recorded only for single-scheme runs, so default receipts keep their shape.
  const schemeRecord = requestedSchemes.length === 1 ? { requestedScheme: requestedSchemes[0] } : {};
  const baseline = opts.baseline && readBaseline(opts.baseline, requestedSchemes);
  const requireBrowser = Boolean(opts.baseline || opts.requireBrowser) || process.env.MIRA_REQUIRE_BROWSER === '1';
  const url = resolveBrowserUrl(targetUrlOrFile);

  if (!url) {
    const browser = { browserStatus: 'skipped', ...schemeRecord, reason: 'No index.html entry point found in directory.' };
    const res = {
      ok: !requireBrowser,
      mode: 'rendered',
      target: String(targetUrlOrFile),
      verifiedAt: new Date().toISOString(),
      files: [],
      staticFindings: [],
      copyFindings: [],
      browser,
      summary: {
        filesChecked: 0,
        staticErrors: 0,
        staticWarnings: 0,
        copyErrors: 0,
        copyWarnings: 0,
        browserStatus: browser.browserStatus,
      },
      receiptSha256: '',
    };
    res.receiptSha256 = computeReceiptSha256(res);
    return res;
  }

  let browserInstance = null;
  const findings = [];
  const schemes = Object.fromEntries(requestedSchemes.map(scheme => [scheme, {}]));
  const selectors = new Set();
  const interactiveChecks = {
    checked: 0,
    passed: 0,
    failed: 0,
    byKind: {
      tab: { checked: 0, passed: 0, failed: 0 },
      radio: { checked: 0, passed: 0, failed: 0 },
      toggle: { checked: 0, passed: 0, failed: 0 },
      details: { checked: 0, passed: 0, failed: 0 },
      input: { checked: 0, passed: 0, failed: 0 },
      button: { checked: 0, passed: 0, failed: 0 },
    },
    controls: [],
  };
  try {
    browserInstance = await launchBrowser();
    const context = await browserInstance.newContext();
    const page = await context.newPage();
    for (const [colorScheme, reports] of Object.entries(schemes)) {
      await page.emulateMedia({ colorScheme });
      for (const { width, height, touch } of BROWSER_VIEWPORTS) {
        const errors = [];
        const log = msg => { if (msg.type() === 'error') errors.push(msg.text()); };
        const error = e => errors.push(e.message);
        page.on('console', log);
        page.on('pageerror', error);
        await page.setViewportSize({ width, height });
        const response = await page.goto(url, { waitUntil: 'load', timeout: opts.timeoutMs || 15000 });
        if (response && !response.ok()) errors.push('HTTP ' + response.status());
        const visibleSelectors = await page.evaluate(() => [...document.querySelectorAll('[id],[class]')]
          .filter(el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          .flatMap(el => [...(el.id ? ['#' + el.id] : []), ...Array.from(el.classList, c => '.' + c)]));
        for (const selector of visibleSelectors) selectors.add(selector);
        const visibleCopy = await page.evaluate(() => document.body.innerText);
        const { issues, ...metrics } = await inspectPage(page, touch);
        for (const { rule, match, severity } of lintCopy(visibleCopy).findings) {
          issues.push([rule, 'Rendered copy: ' + match, severity]);
        }
        if (url.startsWith('file:') && page.url() !== url) errors.push('Local entry navigated away from its verified file.');
        page.off('console', log);
        page.off('pageerror', error);
        if (baseline) checkWiring(baseline.browser.schemes[colorScheme][width].wiring, metrics.wiring, issues);
        reports[width] = { width, height, ...metrics, errors };
        for (const ctrl of metrics.interactiveChecks?.controls || []) {
          interactiveChecks.checked++;
          if (ctrl.ok) interactiveChecks.passed++;
          else interactiveChecks.failed++;
          const bucket = interactiveChecks.byKind[ctrl.kind];
          if (bucket) {
            bucket.checked++;
            if (ctrl.ok) bucket.passed++;
            else bucket.failed++;
          }
          interactiveChecks.controls.push({
            kind: ctrl.kind,
            label: ctrl.label,
            colorScheme,
            viewport: width,
            ok: ctrl.ok,
          });
        }
        for (const msg of errors) issues.push(['browser_runtime_error', msg]);
        for (const [rule, detail, severity = 'error'] of issues) {
          findings.push({ rule, severity, colorScheme, viewport: width, detail });
        }
      }
    }
    await page.emulateMedia({ colorScheme: requestedSchemes[0] });

    // 320px CSS-strip mobile-first test
    await page.setViewportSize({ width: 320, height: 256 });
    await page.goto(url, { waitUntil: 'load', timeout: opts.timeoutMs || 15000 });
    const linked = await page.evaluate(stripResponsiveRules);
    // Chromium blocks CSSOM access even to sibling file:// styles. Edit only the loaded copy.
    if (linked.length) {
      const session = await context.newCDPSession(page);
      const sheets = [];
      session.on('CSS.styleSheetAdded', ({ header }) => {
        if (linked.includes(header.sourceURL)) sheets.push(header);
      });
      await session.send('DOM.enable');
      await session.send('CSS.enable');
      const parser = await context.newPage();
      const pending = new Set(linked);
      for (const { styleSheetId, sourceURL } of [...sheets]) {
        const { text } = await session.send('CSS.getStyleSheetText', { styleSheetId });
        if (/@import\b/i.test(text)) continue;
        const stripped = await parser.evaluate(stripResponsiveRules, text);
        await session.send('CSS.setStyleSheetText', { styleSheetId, text: stripped });
        pending.delete(sourceURL);
      }
      await parser.close();
      await session.detach();
      if (pending.size) findings.push({ rule:'css_strip_incomplete', severity:'error', viewport:320,
        detail:'Could not strip linked styles. Inline imported styles for the mobile check.' });
    }
    const strippedOverflowPx = await page.evaluate(() => {
      void document.body.offsetWidth;
      return Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth));
    });
    if (strippedOverflowPx > 0) {
      findings.push({
        rule: 'mobile_first_css_strip_overflow',
        severity: 'error',
        viewport: 320,
        detail: `320px CSS-strip mobile-first check overflowed by ${strippedOverflowPx}px when @media/@container rules were stripped.`,
      });
    }

    // prefers-reduced-motion: reduce keeps hero/main content visible (opacity > 0)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url, { waitUntil: 'load', timeout: opts.timeoutMs || 15000 });
    const visible = await page.evaluate(() =>
      [...document.querySelectorAll('main, h1, [data-hero], .hero')].map(el =>
        el.checkVisibility({ opacityProperty:true, visibilityProperty:true })));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(url, { waitUntil: 'load', timeout: opts.timeoutMs || 15000 });
    await page.waitForTimeout(150);
    const reducedMotionHidden = await page.evaluate(before => {
      const targets = document.querySelectorAll('main, h1, [data-hero], .hero');
      return before.flatMap((wasVisible, i) =>
        wasVisible && !targets[i]?.checkVisibility({ opacityProperty:true, visibilityProperty:true })
          ? [targets[i]?.localName || 'missing element'] : []);
    }, visible);
    for (const h of reducedMotionHidden) {
      findings.push({
        rule: 'reduced_motion_hides_content',
        severity: 'error',
        detail: `Under prefers-reduced-motion: reduce, <${h}> became invisible.`,
      });
    }

    const browserErrors = findings.filter((f) => f.severity === 'error').length;
    const browserStatus = browserErrors === 0 ? 'passed' : 'failed';
    const browser = {
      browserStatus,
      url,
      ...schemeRecord,
      schemes,
      ...(baseline && { baselineSha256: baseline.receiptSha256 }),
      selectors: [...selectors],
      cssStrip320OverflowPx: strippedOverflowPx,
      reducedMotionVisible: reducedMotionHidden.length === 0,
      interactiveChecks,
      findings,
    };
    const res = {
      ok: browserErrors === 0,
      mode: 'rendered',
      target: url,
      verifiedAt: new Date().toISOString(),
      files: [],
      staticFindings: [],
      copyFindings: [],
      browser,
      summary: {
        filesChecked: 0,
        staticErrors: 0,
        staticWarnings: 0,
        copyErrors: 0,
        copyWarnings: 0,
        browserStatus,
        browserErrors,
        browserWarnings: findings.filter((f) => f.severity === 'warn').length,
      },
      receiptSha256: '',
    };
    res.receiptSha256 = computeReceiptSha256(res);
    return res;
  } catch (err) {
    const reason = `Playwright browser launch/run unavailable: ${err.message}`;
    const browser = {
      browserStatus: requireBrowser ? 'failed' : 'skipped',
      ...schemeRecord,
      reason,
      findings: requireBrowser
        ? [{ rule: 'browser_launch_failed', severity: 'error', detail: reason }]
        : [],
    };
    const res = {
      ok: !requireBrowser,
      mode: 'rendered',
      target: url,
      verifiedAt: new Date().toISOString(),
      files: [],
      staticFindings: [],
      copyFindings: [],
      browser,
      summary: {
        filesChecked: 0,
        staticErrors: 0,
        staticWarnings: 0,
        copyErrors: 0,
        copyWarnings: 0,
        browserStatus: browser.browserStatus,
      },
      receiptSha256: '',
    };
    res.receiptSha256 = computeReceiptSha256(res);
    return res;
  } finally {
    if (browserInstance) {
      await browserInstance.close().catch(() => {});
    }
  }
}

/**
 * Combined static + optional rendered verification for a local directory/file or live URL.
 */
export async function verifyTarget(target, opts = {}) {
  resolveSchemes(opts.scheme); // Reject a bad scheme even when the browser is skipped.
  if (opts.baseline && opts.skipBrowser) throw new Error('Cannot skip browser checks with a baseline.');
  if (/^https?:\/\//i.test(target) || /^file:\/\//i.test(target)) {
    return verifyRendered(target, opts);
  }

  const staticRes = verifyStatic(target, opts);
  let renderedRes = null;

  if (!opts.skipBrowser) {
    const renderEntry = target;
    renderedRes = await verifyRendered(renderEntry, opts);
  }

  const browser = renderedRes
    ? renderedRes.browser
    : { browserStatus: 'skipped', reason: 'skipBrowser option set' };

  const browserFailed = browser.browserStatus === 'failed';
  const requireBrowser = Boolean(opts.baseline || opts.requireBrowser) || process.env.MIRA_REQUIRE_BROWSER === '1';
  const browserOk = !browserFailed && (!requireBrowser || browser.browserStatus === 'passed');

  const ok = staticRes.ok && browserOk;
  const result = {
    ok,
    mode: renderedRes && browser.browserStatus !== 'skipped' ? 'full' : 'static',
    target: staticRes.target,
    verifiedAt: new Date().toISOString(),
    files: staticRes.files,
    staticFindings: staticRes.staticFindings,
    copyFindings: staticRes.copyFindings,
    browser,
    summary: {
      ...staticRes.summary,
      browserStatus: browser.browserStatus,
      browserErrors: (browser.findings || []).filter((f) => f.severity === 'error').length,
      browserWarnings: (browser.findings || []).filter((f) => f.severity === 'warn').length,
    },
    receiptSha256: '',
  };
  result.receiptSha256 = computeReceiptSha256(result);
  return result;
}

/**
 * Write a cryptographically hash-bound verification receipt to disk.
 */
export function writeReceipt(result, outPath) {
  if (!result || typeof result !== 'object') {
    throw new Error('writeReceipt requires a verification result object.');
  }
  const absOut = path.resolve(outPath);
  const receipt = { ...result };
  if (result.files?.length && path.isAbsolute(result.target) && fs.statSync(result.target).isDirectory()) {
    receipt.files = result.files.filter(f => path.relative(absOut, path.resolve(result.target, f.path)) !== '');
    receipt.summary = { ...result.summary, filesChecked: receipt.files.length };
  }
  receipt.receiptSha256 = computeReceiptSha256(receipt);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, `${JSON.stringify(receipt, null, 2)}\n`, 'utf8');
  return { path: absOut, receiptSha256: receipt.receiptSha256 };
}

function browserProofFailures(receipt) {
  const b = receipt.browser;
  const entry = resolveBrowserUrl(receipt.target);
  if (receipt.mode !== 'full' || b?.browserStatus !== 'passed' || !entry || b.url !== entry ||
      b.cssStrip320OverflowPx !== 0 || b.reducedMotionVisible !== true || !Array.isArray(b.findings)) {
    return ['Missing or failed browser verification for this target.'];
  }
  const failures = [];
  const requested = b.requestedScheme;
  if (![undefined, 'both', 'light', 'dark'].includes(requested)) {
    failures.push(`Invalid requestedScheme in receipt: ${JSON.stringify(requested)}.`);
  }
  const single = requested === 'light' || requested === 'dark';
  const expectedSchemes = single ? [requested] : ['light', 'dark'];
  if (single && Object.keys(b.schemes || {}).join() !== requested) {
    failures.push(`Recorded schemes do not match requestedScheme "${requested}".`);
  }
  {
    const ic = b.interactiveChecks;
    if (!ic || typeof ic !== 'object' ||
        !Number.isInteger(ic.checked) || ic.checked < 0 ||
        !Number.isInteger(ic.passed) || ic.passed < 0 ||
        !Number.isInteger(ic.failed) || ic.failed !== 0 ||
        ic.passed !== ic.checked || !Array.isArray(ic.controls) ||
        (single && ic.controls.some(c => c?.colorScheme !== requested))) {
      failures.push('Interactive control verification failed or is incomplete.');
    }
  }
  const ratio = (n, min) => Number.isFinite(n) && n >= min && n <= 21;
  for (const scheme of expectedSchemes) {
    for (const { width, height } of BROWSER_VIEWPORTS) {
      const r = b.schemes?.[scheme]?.[width];
      const badInteractive = (
        !r?.interactiveChecks || typeof r.interactiveChecks !== 'object' ||
        !Number.isInteger(r.interactiveChecks.checked) || r.interactiveChecks.checked < 0 ||
        !Number.isInteger(r.interactiveChecks.passed) || r.interactiveChecks.passed !== r.interactiveChecks.checked ||
        r.interactiveChecks.failed !== 0
      );
      if (r?.width !== width || r.height !== height || !Number.isInteger(r.samples) || r.samples < 1 ||
          r.horizontalOverflowPx !== 0 || !Array.isArray(r.errors) || r.errors.length ||
          (r.minTextRatio === null && r.minLargeTextRatio === null) ||
          (r.minTextRatio !== null && !ratio(r.minTextRatio, 4.5)) ||
          (r.minLargeTextRatio !== null && !ratio(r.minLargeTextRatio, 3)) ||
          (r.minUiRatio !== null && !ratio(r.minUiRatio, 3)) ||
          !Array.isArray(r.wiring) || !Number.isInteger(r.focusExpected) || r.focusExpected < 0 ||
          r.focusExpected !== r.focusChecked || (r.focusExpected ? !ratio(r.minFocusRatio, 3) : r.minFocusRatio !== null) ||
          badInteractive) {
        failures.push(`Incomplete or failed browser measurements at ${width}px (${scheme}).`);
      }
    }
  }
  return failures;
}

/**
 * Verify a previously written receipt against both its own SHA-256 integrity hash
 * and the current live SHA-256 hashes of all target source files on disk.
 *
 * @param {string} receiptPath
 * @param {string | string[]} [targetFiles]
 * @param {{ requireBrowser?: boolean, requireBothSchemes?: boolean }} [options]
 * @returns {{ ok: boolean, failures: string[], warnings: string[], receipt: object | null, checkedFiles: Array<{ path: string, sha256: string, matched: boolean }> }}
 */
export function verifyReceipt(receiptPath, targetFiles, { requireBrowser = false, requireBothSchemes = false } = {}) {
  const failures = [];
  const warnings = [];
  const checkedFiles = [];

  if (typeof receiptPath !== 'string' || !fs.existsSync(receiptPath)) {
    return {
      ok: false,
      failures: [`Verification receipt not found: ${receiptPath || '(none)'}`],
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

  if (!receipt || !Array.isArray(receipt.files) || !receipt.files.length ||
      !receipt.target || typeof receipt.target !== 'string') {
    failures.push('Missing local verification target or source files.');
    return { ok: false, failures, warnings, receipt, checkedFiles };
  }
  if (receipt.receiptSha256 !== computeReceiptSha256(receipt)) failures.push('Receipt integrity check failed.');
  if (receipt.ok !== true || receipt.browser?.browserStatus === 'failed' ||
      [receipt.staticFindings, receipt.copyFindings, receipt.browser?.findings ?? []]
        .some(list => !Array.isArray(list) || list.some(f => f?.severity === 'error'))) {
    failures.push('Receipt contains failed checks.');
  }
  if (receipt.browser?.browserStatus === 'skipped') warnings.push('Browser verification skipped.');
  // Always enumerate the recorded root. A supplied list cannot hide new files.
  const root = receipt.target;
  if (!path.isAbsolute(root) || !fs.existsSync(root)) {
    failures.push('Original verification target missing.');
  } else {
    if (requireBrowser || receipt.mode === 'full' || receipt.browser?.browserStatus === 'passed') {
      failures.push(...browserProofFailures(receipt));
      if (requireBothSchemes && (!receipt.browser?.schemes?.light || !receipt.browser?.schemes?.dark)) {
        failures.push('Final browser proof requires both light and dark schemes.');
      }
    }
    const collected = collectSourceFiles(root);
    const entries = collected.entries.filter(e => !collected.isDir || path.relative(receiptPath, e.absPath) !== '');
    if (Array.isArray(targetFiles)) {
      const supplied = new Set(targetFiles.filter(f => typeof f === 'string' && f.trim()).map(f => path.resolve(f)));
      if (supplied.size !== entries.length || targetFiles.length !== entries.length ||
          entries.some(e => !supplied.has(e.absPath))) failures.push('Target file set mismatch.');
    } else if (targetFiles !== undefined && (typeof targetFiles !== 'string' ||
               !targetFiles.trim() || path.resolve(targetFiles) !== root)) {
      failures.push('Target path mismatch.');
    }
    const expected = new Map(receipt.files.map(f => [f?.path, f?.sha256]));
    if (expected.size !== entries.length || expected.size !== receipt.files.length) failures.push('Source file set changed.');
    for (const { absPath, relPath } of entries) {
      const sha256 = sha256Buffer(fs.readFileSync(absPath));
      const matched = expected.get(relPath) === sha256;
      checkedFiles.push({ path: relPath, sha256, matched });
      if (!matched) failures.push('New or changed file: ' + relPath);
    }
  }
  return { ok: !failures.length, failures, warnings, receipt, checkedFiles };
}
