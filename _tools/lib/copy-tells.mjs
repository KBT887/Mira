/**
 * 2nd-generation AI copy-slop linter for Mira.
 * Zero external dependencies. Pure Node ESM.
 *
 * Catches subtle late-2026 LLM copy tells:
 *   1. Default AI persona/brand cast (Priya, Marcus, Kestrel, Halcyon, Elena Vance, ...)
 *   2. Fake artisanal specifics (Batch No. 047, Est. 20XX, Handcrafted in ...)
 *   3. Self-virtue marketing buzzwords (seamlessly, elevate your, quietly, honest design, ...)
 *   4. AI prose contrast cliches (rather than, instead of, not just X it's Y, it's not X — it's Y)
 *   5. Anthropic/micro-tells ('A · B · C' middots, 'WORD — fragment' slogans, '→' arrow CTAs)
 *   6. Withheld visitor facts (Price on request, Contact for pricing, Lorem ipsum, TBD/TODO/PLACEHOLDER)
 *   7. Leaked code/internal jargon (local home paths, SKILL.md, AGENTS.md, job.json, .tsx/.jsx, server.js, localhost:)
 */

const ENTITY_MAP = {
  '&middot;': '·',
  '&#183;': '·',
  '&#xb7;': '·',
  '&bull;': '•',
  '&#8226;': '•',
  '&rarr;': '→',
  '&#8594;': '→',
  '&#x2192;': '→',
  '&mdash;': '—',
  '&#8212;': '—',
  '&#x2014;': '—',
  '&ndash;': '–',
  '&#8211;': '–',
  '&rsquo;': "'",
  '&lsquo;': "'",
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&amp;': '&',
};

const ENTITY_RE = /&(?:middot|#183|#x[bB]7|bull|#8226|rarr|#8594|#x2192|mdash|#8212|#x2014|ndash|#8211|rsquo|lsquo|#39|apos|nbsp|amp);/g;

function decodeLineEntities(line) {
  return line.replace(ENTITY_RE, (m) => ENTITY_MAP[m.toLowerCase()] ?? m);
}

// A time, price or weekday marks a line as visitor information.
const FACT_RE = /\d(?::\d\d)?\s?[ap]\.?m\b|[$£€]\s?\d|\b\d{1,2}:\d\d\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i;

export const COPY_TELL_RULES = [
  // 1. 2nd-gen AI default persona / brand cast
  {
    rule: 'ai_default_cast',
    severity: 'error',
    re: /(?<![-_./])\b(?:Priya(?:\s+(?:Raman|Shah|Nair|Patel|Sharma|Menon))?|Elena\s+Vance|Amara\s+Okafor|Daniel\s+Okafor|Elara(?:\s+[A-Z][a-z]+)?|Kestrel|Halcyon|Aether)\b(?![-_./=])/gi,
    detail: '2nd-gen AI default persona or fictional brand name; replace with real sourced names or real customer evidence.',
  },
  {
    // Case-sensitive for proper-noun names that could collide with HTML/code tokens (e.g. aria-label)
    rule: 'ai_default_cast',
    severity: 'error',
    re: /(?<![-_./])\b(?:Aria(?:\s+[A-Z][a-z]+)?|Vanguard|Nexus)\b(?![-_./=])/g,
    detail: '2nd-gen AI default persona or brand name (Aria/Vanguard/Nexus); replace with real sourced identity.',
  },

  {
    // Case-sensitive: "800 lumen", "Marcus Rashford" and "Lumina Theatre" are ordinary copy.
    // shortcut: a real surname outside this list passes, extend the list when a new default shows up
    rule: 'ai_default_cast',
    severity: 'error',
    re: /(?<![-_./])(?<!\d\s*)\b(?:Marcus\b(?:\s+(?:Chen|Reed|Webb|Thorne|Vance|Okafor)\b|(?!\s+[A-Z]))|(?:Lumen|LUMEN|Lumina|LUMINA)\b(?:\s+(?:Labs?|AI|Studio)\b|(?!\s+(?:[A-Z]|output\b|rating\b))))(?![-_/=]|\.\w)/g,
    detail: '2nd-gen AI default persona or brand name (Marcus/Lumen/Lumina); replace with real sourced identity.',
  },

  // 2. Fake artisanal specifics
  {
    rule: 'fake_artisanal_specific',
    severity: 'error',
    re: /\b(?:Batch\s+(?:No\.?|#)\s*\d+|Est\.?\s*(?:19|20)[Xx]{2}|Small[- ]batch\s+artisanal|Artisanal\s+small[- ]batch)\b/gi,
    detail: 'Fake artisanal specificity filler; replace with verified factual details from primary sources.',
  },

  {
    // A place of making can be a plain fact, so this only warns.
    rule: 'fake_artisanal_specific',
    severity: 'warn',
    re: /\bHandcrafted\s+(?:in|for)\s+[A-Za-z][A-Za-z0-9 ,'-]{1,36}/gi,
    detail: 'Check this is a verified fact from a primary source, not artisanal filler.',
  },

  // 3. Self-virtue marketing buzzwords
  {
    rule: 'self_virtue_buzzword',
    severity: 'error',
    re: /\b(?:seamlessly|elevate\s+your|unleash(?:ing|ed|es)?|reimagin(?:e|ed|ing|es)|game[- ]changing|cutting[- ]edge|next[- ]gen(?:eration)?(?!\s+sequenc)|(?:hand)?crafted\s+with\s+(?:care|precision|passion|love|intent(?:ion)?)|quietly\s+(?:powerful|confident|luxurious|premium|brilliant|elegant|radical|remarkable|revolutioni[sz]\w*|transform\w*|redefin\w*|reshap\w*|chang\w*)|quietly\s+works|works\s+quietly|intentionally\s+(?:designed|crafted|built)|honest\s+design|thoughtfully\s+(?:crafted|designed))\b/gi,
    wrap: true,
    detail: 'AI self-virtue or hype buzzword; show concrete facts and outcomes instead of praising the design.',
  },

  // 4. AI prose contrast cliches
  {
    rule: 'ai_contrast_cliche',
    severity: 'error',
    re: /\b(?:not\s+just\b[^.!?\n]{1,90}(?:,|—|–|--|;|\.)\s*(?:it['’]s|it\s+is|but|we['’]re|they['’]re)\b|it['’]s\s+not\b[^.!?\n]{1,90}(?:,|—|–|--|;|\.)\s*it['’]s\b|it\s+is\s+not\b[^.!?\n]{1,90}(?:,|—|–|--|;|\.)\s*(?:it['’]s|it\s+is)\b)/gi,
    wrap: true,
    detail: 'AI prose contrast cliche ("rather than", "instead of", "not just X, it\'s Y"); state directly what the thing does.',
  },

  {
    rule: 'ai_contrast_cliche',
    severity: 'warn',
    re: /\b(?:rather\s+than|instead\s+of)\b/gi,
    wrap: true,
    detail: 'Possible AI contrast framing; if it is selling rather than instructing, state directly what the thing does.',
  },

  // 5. Anthropic / micro-tells
  {
    rule: 'middot_stuffed_copy',
    severity: 'error',
    re: /[A-Za-z0-9][^·•\n]{0,28}\s*[·•]\s*[A-Za-z0-9][^·•\n]{0,28}\s*[·•]\s*[A-Za-z0-9][^·•\n]{0,28}/g,
    allow: match => FACT_RE.test(match),
    detail: 'Middot-stuffed eyebrow or subtitle ("A · B · C"); write a plain phrase or real navigation instead.',
  },
  {
    rule: 'slogan_dash_heading',
    severity: 'error',
    re: /\b[A-Z]{2,}(?:\s+[A-Z]{2,}){0,2}\s+(?:—|–|--)\s+[A-Za-z][^\n.!?]{2,64}/g,
    allow: (match) => /^(?:VAT|GST|HST|OPEN|CLOSED|HOURS|PRICE|PARKING|NOTE)\s/.test(match) || FACT_RE.test(match),
    detail: 'Template "WORD — fragment" slogan heading; write a direct, specific headline.',
  },
  {
    rule: 'arrow_stuffed_cta',
    severity: 'error',
    re: /(?:[A-Za-z0-9][^\n<>]{0,42}\s*(?:→|➔|➜|⟶)|(?:→|➔|➜|⟶)\s*[A-Za-z0-9][^\n<>]{0,42})/g,
    detail: 'Arrow-stuffed CTA ("→"); use clear action text without template arrow punctuation.',
  },

  {
    rule: 'label_year_header',
    severity: 'error',
    re: /\b[A-Z]{2,}(?:\s+[A-Z]{2,}){0,2}\s*\/\/\s*(?:19|20)\d{2}\b/g,
    wrap: true,
    detail: 'Template "LABEL // YEAR" header; write a plain heading.',
  },

  // 6. Withheld visitor facts & placeholders
  {
    rule: 'withheld_visitor_fact',
    severity: 'error',
    re: /\b(?:price\s+on\s+request|pricing\s+(?:available\s+)?on\s+request|contact\s+(?:us\s+)?for\s+pricing|lorem\s+ipsum|tbd|todo|fixme)\b/gi,
    wrap: true,
    detail: 'Withheld visitor fact or unfinished placeholder copy; surface real prices, hours, and details.',
  },
  {
    rule: 'withheld_visitor_fact',
    severity: 'error',
    re: /(?:\bPLACEHOLDER\b|\[\s*placeholder\s*\]|\bplaceholder\s+(?:text|copy|image|photo|name|content)\b)/g,
    detail: 'Unfinished PLACEHOLDER copy visible to users; replace with real sourced content.',
  },

  // 7. Leaked code / internal jargon
  {
    rule: 'leaked_code_jargon',
    severity: 'error',
    re: /(?:[A-Za-z]:\\Users\\[^\s"'<>]*|(?:^|[\s"'(\[])\/Users\/[^\s"'<>]*|\bSKILL\.md\b|\bAGENTS\.md\b|\bjob\.json\b|(?<![A-Za-z0-9_])[\w-]*\.(?:tsx|jsx)\b|\bserver\.js\b|\blocalhost:\d*)/g,
    detail: 'Internal file path, tooling file, or code jargon leaked into user-facing copy.',
  },
];

/**
 * Lint user-facing copy for 2nd-generation AI tells, withheld facts, and leaked code jargon.
 *
 * @param {string} text
 * @param {{ filename?: string }} [opts]
 * @returns {{ ok: boolean, findings: Array<{ rule: string, severity: string, match: string, line: number, detail: string, file?: string }> }}
 */
export function lintCopy(text, { filename } = {}) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: true, findings: [] };
  }

  const lines = text.split(/\r?\n/);
  const findings = [];
  const seen = new Set();

  const decodedLines = lines.map(decodeLineEntities);
  // Same length as the per-line text, with single line breaks turned into spaces (blank lines stay).
  const wrapped = decodedLines.join('\n').replace(/(?<=\S[ \t]*)\n(?=[ \t]*\S)/g, ' ');
  const lineStarts = [0];
  for (const line of decodedLines) lineStarts.push(lineStarts.at(-1) + line.length + 1);

  function scan(def, haystack, lineAt) {
    def.re.lastIndex = 0;
    let m;
    while ((m = def.re.exec(haystack)) !== null) {
      const matched = m[0].trim();
      if (!matched) {
        def.re.lastIndex += 1;
        continue;
      }
      if (def.allow?.(matched, haystack)) continue;
      const lineNum = lineAt(m.index);
      const key = `${def.rule}|${lineNum}|${matched.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const finding = {
        rule: def.rule,
        severity: def.severity,
        match: matched.length > 100 ? `${matched.slice(0, 97)}...` : matched,
        line: lineNum,
        detail: def.detail,
      };
      if (filename) finding.file = filename;
      findings.push(finding);
    }
  }

  for (const def of COPY_TELL_RULES) {
    if (def.wrap) scan(def, wrapped, (at) => lineStarts.findLastIndex((start) => start <= at) + 1);
    else decodedLines.forEach((line, idx) => scan(def, line, () => idx + 1));
  }
  findings.sort((a, b) => a.line - b.line);

  const ok = findings.every((f) => f.severity !== 'error');
  return { ok, findings };
}
