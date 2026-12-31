import fs from 'node:fs';
import path from 'node:path';

// OKLCH -> OKLab -> linear sRGB. WCAG luminance uses the linear channels directly.
function luminance(name, color) {
  if (!Array.isArray(color) || color.length !== 3 || !color.every(Number.isFinite))
    throw new Error(`${name} needs [lightness, chroma, hue]`);
  const [L, C, h] = color;
  if (L < 0 || L > 1 || C < 0 || h < 0 || h >= 360) throw new Error(`Invalid OKLCH for ${name}`);
  const a = C * Math.cos(h * Math.PI / 180);
  const b = C * Math.sin(h * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
  // Reject colors requiring device-dependent gamut mapping. Allow matrix roundoff.
  if (rgb.some(x => !Number.isFinite(x) || x < -1e-6 || x > 1.000001))
    throw new Error(`${name} is outside sRGB. Reduce chroma or adjust lightness.`);
  const [r, g, blue] = rgb.map(x => Math.max(0, Math.min(1, x)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
}

const tokenName = /^[a-z][a-z0-9-]*$/;

function namedEntries(key, group = {}) {
  if (!group || typeof group !== 'object' || Array.isArray(group))
    throw new Error(`Expected a map for ${key}`);
  const entries = Object.entries(group);
  for (const [name] of entries) {
    if (!tokenName.test(name)) throw new Error(`Invalid ${key} name: ${name}`);
  }
  return entries;
}

function plainText(key, value) {
  if (typeof value !== 'string' || !value.trim() || /[\x00-\x1f\u2028\u2029]/.test(value))
    throw new Error(`${key} needs non-empty single-line text`);
  return value.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*_\[\]|~#]|^[-+]/g, '\\$&').replace(/^(\d+)([.)])/, '$1\\$2');
}

function checkFields(input, allowed, prefix = '') {
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) throw new Error(`Unknown palette field: ${prefix}${key}`);
  }
}

function designDecisions(input, tokens, css) {
  const lines = [];
  for (const [key, title] of [['spacing', 'Spacing'], ['radii', 'Radii']]) {
    const entries = namedEntries(key, input[key]);
    if (!entries.length) continue;
    lines.push('', `## ${title}`, '');
    tokens[key] = {};
    for (const [name, value] of entries) {
      if (!Number.isFinite(value) || value < 0) throw new Error(`${key}.${name} needs non-negative pixels`);
      tokens[key][name] = { $type: 'dimension', $value: { value, unit: 'px' } };
      css.push(`  --${key}-${name}: ${value}px;`);
      lines.push(`- \`--${key}-${name}\` · ${value}px`);
    }
  }
  const roles = namedEntries('typography', input.typography);
  if (roles.length) lines.push('', '## Typography', '');
  for (const [name, role] of roles) {
    const { family, size, weight, lineHeight } = role ?? {};
    if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(weight) || weight < 1 || weight > 1000
        || !Number.isFinite(lineHeight) || lineHeight <= 0)
      throw new Error(`Invalid typography.${name} size, weight or lineHeight`);
    checkFields(role, ['family', 'size', 'weight', 'lineHeight'], `typography.${name}.`);
    lines.push(`- ${name} · ${plainText('typography.' + name, family)} · ${size}px · weight ${weight} · line height ${lineHeight}`);
  }
  const { rules = [] } = input;
  if (!Array.isArray(rules)) throw new Error('Expected an array of rules');
  if (rules.length) lines.push('', '## Rules', '');
  for (const rule of rules) lines.push(`- ${plainText('rules', rule)}`);
  return lines;
}

function compile(input) {
  checkFields(input, ['primitive', 'semantic', 'component', 'contrast', 'name', 'direction', 'voice', 'omitted',
    'spacing', 'radii', 'typography', 'rules']);
  const tokens = {}, css = [':root {'], raw = new Map(), roles = new Map();
  for (const [tier, parent] of [['primitive'], ['semantic', 'primitive'], ['component', 'semantic']]) {
    const group = input[tier];
    if (!group || typeof group !== 'object' || Array.isArray(group) || !Object.keys(group).length)
      throw new Error(`Missing ${tier} tokens`);
    tokens[tier] = {};
    for (const [name, value] of Object.entries(group)) {
      if (!tokenName.test(name)) throw new Error(`Invalid token name: ${name}`);
      if (parent && (typeof value !== 'string' || !Object.hasOwn(tokens[parent], value)))
        throw new Error(`${tier}.${name} needs a ${parent} reference`);
      if (tier === 'component' && roles.has(name)) throw new Error(`Ambiguous role: ${name}`);
      if (!parent) raw.set(name, luminance(name, value));
      else roles.set(name, (parent === 'primitive' ? raw : roles).get(value));
      const $value = parent ? `{${parent}.${value}}` : { colorSpace: 'oklch', components: value };
      tokens[tier][name] = { $type: 'color', $value };
      const color = parent ? `var(--${parent}-${value})` : `oklch(${value.join(' ')})`;
      css.push(`  --${tier}-${name}: ${color};`);
    }
  }
  const limits = { text: 4.5, ui: 3 }, min = { text: Infinity, ui: Infinity };
  const unchecked = new Set(Object.keys(input.component));
  if (!Array.isArray(input.contrast)) throw new Error('Declare text and ui contrast pairs');
  const pairs = input.contrast.map(pair => {
    if (!Array.isArray(pair) || pair.length !== 3) throw new Error('Expected [kind, foreground, background]');
    const [kind, fg, bg] = pair;
    if (typeof kind !== 'string' || !Object.hasOwn(limits, kind) || !roles.has(fg) || !roles.has(bg))
      throw new Error(`Unknown contrast role or kind in ${pair}`);
    const a = roles.get(fg), b = roles.get(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < limits[kind]) throw new Error(`${kind} contrast ${fg} on ${bg}: ${ratio} below ${limits[kind]}:1`);
    min[kind] = Math.min(min[kind], ratio);
    unchecked.delete(fg);
    unchecked.delete(bg);
    return `- ${kind} · ${fg} on ${bg} · ${ratio.toFixed(3)}:1`;
  });
  if (unchecked.size) throw new Error(`Unchecked component colors: ${[...unchecked].join(', ')}`);
  if (!Number.isFinite(min.text + min.ui)) throw new Error('Test at least one text and one ui pair');
  const decisions = designDecisions(input, tokens, css);
  return {
    files: { 'tokens.css': [...css, '}', ''].join('\n'), 'tokens.json': JSON.stringify(tokens, null, 2) + '\n' },
    pairs, decisions, minTextRatio: min.text, minUiRatio: min.ui,
  };
}

function write(outDir, { files, minTextRatio, minUiRatio }) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(outDir, name), content);
  return { files: Object.keys(files), minTextRatio, minUiRatio };
}

export function buildTokens(input, outDir) {
  return write(outDir, compile(input));
}

export function emitDesignMd(input, outDir) {
  const compiled = compile(input);
  const { name, direction, voice, omitted = {} } = input;
  for (const [key, value] of Object.entries({ name, direction, voice })) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing ${key}`);
  }
  if (!omitted || typeof omitted !== 'object' || Array.isArray(omitted)
      || Object.entries(omitted).some(([key, why]) => !key.trim() || typeof why !== 'string' || !why.trim()))
    throw new Error('Each omitted feature needs a reason');
  const file = path.join(outDir, 'DESIGN.md');
  const marker = '<!-- Generated by Mira. Edit the source palette, then regenerate. -->';
  if (fs.existsSync(file) && !fs.readFileSync(file, 'utf8').startsWith(marker))
    throw new Error('Refusing to overwrite an existing DESIGN.md outside Mira');
  compiled.files['DESIGN.md'] = [
    marker, `# ${name}`, '', '## Direction', '', direction, '', '## Voice & Content Strategy', '', voice,
    '', '## Colors', '', 'Use [tokens.css](tokens.css) in the UI and [tokens.json](tokens.json) in design tools.', '',
    ...Object.entries(input.component).map(([key, role]) => `- \`--component-${key}\` uses \`--semantic-${role}\``),
    '', '## Contrast', '', ...compiled.pairs,
    ...compiled.decisions,
    '', '## Omitted', '', ...Object.entries(omitted).map(([key, why]) => `- ${key} — ${why}`),
    ...(Object.keys(omitted).length ? [] : ['No omissions recorded.']), '',
  ].join('\n');
  return write(outDir, compiled);
}
