import test from 'node:test';
import { hasBrowser } from './lib/browser.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { makeTempDir } from './temp-fixture.mjs';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  searchLocalDesignLibrary,
  searchInteractionReferences,
  parseUiCatalogMarkdown,
  buildModernReferencePack,
} from './lib/reference-sources.mjs';
import { benchmarkSites } from './lib/scrape-benchmark.mjs';
import { createJobTemplate, routeCards, buildPortableBrief } from './lib/brief.mjs';
import { checkDirection } from './lib/gates.mjs';

const browser = await hasBrowser();

test('explicit interactions rank title before anatomy and exclude industry-only hits', t => {
  const openUiPath = makeTempDir(t, 'mira-rank-');
  fs.mkdirSync(path.join(openUiPath, 'guides'));
  const entries = { a: 'photos.md', b: 'menu.md', c: 'action.md' };
  fs.writeFileSync(path.join(openUiPath, 'guides/index.json'), JSON.stringify({ entries }));
  fs.writeFileSync(path.join(openUiPath, entries.a), '# AI Dashboard Analytics Dark Mode');
  fs.writeFileSync(path.join(openUiPath, entries.b), '# Menu Dropdown');
  fs.writeFileSync(path.join(openUiPath, entries.c), '# Menu\n## Interaction anatomy\nDropdown');
  const result = searchInteractionReferences('dropdown', { openUiPath, industry: 'saas' });
  assert.deepEqual(result.entries.map(x => x.code), ['b', 'c']);
});

test('R-07: Safeguard 8 blocks heavy jobs missing live scraped leaders, visual references, UI libraries, or contemporary era check', () => {
  const job = createJobTemplate({ brief: 'Design an interactive Moon guide app for phones' });
  const d = job.direction;
  d.peopleProblem = 'Phone skywatchers lose context switching between monthly grids and day readings.';
  d.nextDecision = 'Inspect tonight phase and jump to upcoming lunar events in one tap.';
  d.understanding = {
    whatIsCreated: 'An interactive mobile-first December lunar companion.',
    audience: 'Skywatchers checking the Moon on their phones.',
    currentProblem: d.peopleProblem,
    targetOutcome: d.nextDecision,
    missingInfo: 'Geocentric ephemeris excludes local moonrise times.',
    successCriteria: 'Matches ephemeris data and looks like a modern 2026 app.',
  };
  d.sources = [
    { url: 'https://source-a.example.test', observedAt: '2026-12-28', observation: 'Verified daily lunar illumination dataset.', status: 'verified' },
    { url: 'https://source-b.example.test', observedAt: '2026-12-28', observation: 'Verified primary lunar phase UTC timestamps.', status: 'verified' },
  ];
  d.domainCheck = {
    factualAccuracy: 'Verified against primary ephemeris CSV.',
    readingConditions: 'Dark night-sky surface with high contrast.',
    educationalClarity: 'Plain viewing tips beside each metric.',
    jargonExplanation: 'Separates UTC phase instant from noon sample.',
    sourceCitations: 'Direct source links in disclosure.',
  };
  d.competitors = Array.from({ length: 5 }, (_, i) => ({
    name: `Leader ${i + 1}`, barObserved: 'Fast date navigation', gapToBeat: 'Cluttered ad banners',
  }));
  for (const l of d.appliedLessons) {
    l.whyItApplies = 'Mobile skywatchers need fast one-handed controls with zero accidental taps.';
    l.choice = 'Bottom precision scrubber paired with segmented phase jumps.';
    l.rejected = 'Antique static clock layout.';
  }

  job.director.overlay = {
    niche: 'Mobile lunar guide',
    leadersCited: d.competitors.map(c => c.name),
    nicheLaws: ['Label the time zone', 'Show the chosen date', 'Keep the phase legible outdoors'],
    nicheSlopTells: ['Invented moonrise', 'Swapped phase dates', 'Unlabelled time zone'],
    mustCarryFacts: ['The reference time is UTC'],
  };

  // RED: empty modernReferences scaffold must fail Safeguard 8
  const red = checkDirection(job);
  assert.equal(red.ok, false);
  assert.ok(red.failures.some((f) => /Safeguard 8/.test(f)), JSON.stringify(red.failures));

  // GREEN: complete modernReferences passes Safeguard 8
  d.modernReferences = {
    scrapedLeaders: [
      { url: 'https://science.nasa.gov/moon/', typographyObserved: 'Geometric sans + mono labels', whyItWorks: 'High-impact real lunar imagery with crisp dark surfaces.', whatNotToCopy: 'Do not copy NASA portal nav or editorial articles.' },
      { url: 'https://www.timeanddate.com/moon/phases/', typographyObserved: 'Clean sans tabular tables', whyItWorks: 'Clear instant phase times and percentage readouts.', whatNotToCopy: 'Do not copy dense ad-heavy page chrome.' },
    ],
    visualReferences: [
      { source: 'mobbin-mcp', titleOrQuery: 'Lumy & Moonlitt iOS dark sky', takeaway: 'Horizontal tick scrubber, frosted dark metric tiles, crisp sans + tabular numerals.' },
      { source: 'local-design-library', titleOrQuery: 'darkmodedesign interactive data', takeaway: 'Deep slate layered surfaces with subtle 1px translucent borders.' },
    ],
    uiLibraries: [
      { library: 'NumberFlow', stack: 'html', use: 'Keep the phase percentage aligned during a change', licenseNote: 'Reference only, no code reused',
        url: 'https://number-flow.barvian.me/', observedAt: '2026-12-28', observation: 'Only the changing digits roll while the percent sign stays still.' },
    ],
    aestheticEraCheck: 'Contemporary 2026 iOS/web companion using geometric sans + JetBrains Mono, layered glass tiles, and bottom scrubber — zero antique serif defaults.',
  };
  const green = checkDirection(job);
  assert.equal(green.ok, true, JSON.stringify(green.failures));
  const library = job.direction.modernReferences.uiLibraries[0];
  for (const field of Object.keys(library)) {
    const original = library[field];
    library[field] = '   ';
    assert.ok(checkDirection(job).failures.some(s => s.includes('uiLibraries[0]')), field);
    library[field] = original;
  }
});

test('v13 requires dated inspection evidence for every UI library and preserves earlier jobs', () => {
  const job = createJobTemplate({ brief: 'Design an interactive Moon guide app for phones' });
  const libs = job.direction.modernReferences.uiLibraries;
  const choice = { library: 'NumberFlow', stack: 'html', use: 'Keep the phase percentage aligned', licenseNote: 'No code reused' };
  const inspected = { ...choice, url: 'https://number-flow.barvian.me/', observedAt: '2026-12-28',
    observation: 'Only the changing digits roll while the percent sign stays still.' };
  const issues = () => checkDirection(job).failures.filter(f => f.includes('uiLibraries['));
  libs[0] = inspected;
  libs.push(choice);
  assert.ok(issues().some(f => f.includes('uiLibraries[1]')));
  job.workflowVersion = 12;
  assert.deepEqual(issues(), []);
  job.workflowVersion = 13;
  for (const bad of [
    { url: 'not a URL' }, { url: 'javascript:alert(1)' }, { url: '', file: 'missing-preview.html' },
    { observedAt: '2026-02-29' }, { observedAt: '2099-01-01' },
    { observation: 'Good' }, { observation: '   ' + choice.use.toUpperCase() },
  ]) {
    libs[1] = { ...inspected, ...bad };
    assert.ok(issues().some(f => f.includes('uiLibraries[1]')), JSON.stringify(bad));
  }
  libs[1] = { ...inspected, url: '', file: import.meta.filename };
  assert.deepEqual(issues(), []);
});

test('R-07: Local SQLite design library search, UI catalog parser, and card 14 routing work end-to-end', (t) => {
  const dir = makeTempDir(t, 'mira-refs-');

  const dbPath = path.join(dir, 'library.db');
  const thumbFile = path.join(dir, 'demo.webp');
  fs.writeFileSync(thumbFile, 'stub');
  const db = new DatabaseSync(dbPath);
  db.exec('CREATE TABLE designs (title TEXT, category TEXT, source TEXT, url TEXT, description TEXT, tags TEXT, thumb_path TEXT, first_seen TEXT)');
  const ins = db.prepare('INSERT INTO designs VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  ins.run('Dark Space Observatory', 'website', 'darkmodedesign', 'https://example.test/space', 'Interactive dark astronomy site', 'dark space astronomy', thumbFile, '2026-12-27');
  ins.run('Generic Bakery Logo', 'logo', 'logobook', 'https://example.test/logo', 'Monochrome mark', 'logo bakery', '', '2026-12-20');
  ins.run('Minimal Weather App', 'website', 'minimal-gallery', 'https://example.test/weather', 'Clean weather forecast web UI', 'weather minimal dark', '', '2026-12-26');
  db.close();

  const libRes = searchLocalDesignLibrary('Interactive astronomy dark weather app', { dbPath, limit: 5 });
  assert.equal(libRes.configured, true);
  assert.equal(libRes.totalEntries, 3);
  assert.equal(libRes.entries[0].title, 'Dark Space Observatory');
  assert.equal(libRes.entries[0].thumbExists, true);
  assert.ok(libRes.entries.every((e) => e.category !== 'logo'), 'Non-brand queries should exclude static logo-only entries');

  const catalogPath = path.join(dir, 'ui-libraries.md');
  fs.writeFileSync(catalogPath, [
    '| Site | Type | Technology | Plain-HTML usable? | Price | Licence |',
    '|---|---|---|---|---|---|',
    '| [transitions.dev](https://transitions.dev) | Effect library | CSS | Yes (CSS) | Free | Commercial use |',
    '| [reactbits.dev](https://reactbits.dev) | Component + effect | React | Not as-is (React); short enough to port by hand | Free | MIT + Commons Clause |',
  ].join('\n'));
  const parsed = parseUiCatalogMarkdown(catalogPath);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].plainHtmlUsable, true);

  const pack = buildModernReferencePack('Interactive dark Moon app for phone', { stack: 'html', libraryDbPath: dbPath, uiCatalogPath: catalogPath });
  assert.equal(pack.localLibrary.entries[0].title, 'Dark Space Observatory');
  assert.equal(pack.uiLibraries.catalogTotal, 2);
  assert.ok(pack.mobbinAndGalleries.mobbinMcp.queries.length >= 2);
  assert.match(pack.contemporaryGuardrail, /2026/);

  assert.equal(routeCards('Scrape top niche leaders and pull Mobbin and UI libraries')[0].id, '14');
  const brief = buildPortableBrief({ brief: 'Design a modern dark weather app' });
  assert.match(brief.markdown, /Safeguard 8/);
  assert.match(brief.markdown, /mira\.mjs benchmark/);
});

test('R-07: Live benchmark extractor captures computed fonts, colors, screenshots, and 390px overflow on a real browser page', { skip: !browser }, async (t) => {
  const dir = makeTempDir(t, 'mira-bench-');
  const htmlPath = path.join(dir, 'sample.html');
  fs.writeFileSync(htmlPath, `<!doctype html><html><head><title>Sample Modern Leader</title><style>
    body{margin:0;background:#0b0e14;color:#f1f5f9;font:16px/1.5 system-ui,sans-serif}
    header{position:sticky;top:0;display:flex;justify-content:space-between;padding:16px 24px;backdrop-filter:blur(12px)}
    h1{font-size:48px;margin:24px} .cta{display:inline-block;background:#38bdf8;color:#081018;padding:12px 20px;border-radius:999px;margin:0 24px;text-decoration:none}
  </style></head><body><header><nav><a href="#a">Forecast</a><a href="#b">Phases</a></nav></header><main><h1>Lunar Telemetry</h1><p>Live sky metrics.</p><a class="cta" href="#go">Explore tonight</a></main></body></html>`);

  const outDir = path.join(dir, 'out');
  const res = await benchmarkSites([pathToFileURL(htmlPath).href], { outDir });
  assert.equal(res.ok, true);
  assert.equal(res.succeeded, 1);
  const site = res.sites[0];
  assert.equal(site.colors.themeMode, 'dark');
  assert.equal(site.typography.displayToBodyRatio, 3);
  assert.equal(site.patterns.hasStickyHeader, true);
  assert.equal(site.patterns.mobile390OverflowPx, 0);
  assert.ok(fs.existsSync(site.screenshots.desktop));
  assert.ok(fs.existsSync(site.screenshots.mobile));
  assert.ok(fs.existsSync(path.join(outDir, 'benchmark.json')));
});

test('R-08: open-ui interaction recordings and brand DESIGN.md library are searched from local clones, and stay optional', (t) => {
  const root = makeTempDir(t, 'mira-refs-');
  const openUi = path.join(root, 'open-ui');
  const entry = (code, title, anatomy) => {
    fs.mkdirSync(path.join(openUi, 'guides', 'references', code), { recursive: true });
    fs.writeFileSync(path.join(openUi, 'guides', 'references', code, 'DESIGN.md'),
      `# ${title}\n\n[Play recording](../../../library/by-app/X/shots/${code}/video.mp4)\n\n## Interaction anatomy\n\n${anatomy}\n\n## Implementation checks\n`);
    return [code, `guides/references/${code}/DESIGN.md`];
  };
  fs.writeFileSync(path.join(openUi, 'guides', 'index.json'), JSON.stringify({ entries: Object.fromEntries([
    entry('1111111111', 'Shots 1 · Duolingo Bottom Sheet Picker', '- **Elements** · Bottom Sheet, Button'),
    entry('2222222222', 'Shots 2 · Apple Logo Shimmer', '- **Effects** · Shimmer'),
  ]) }));
  const designMd = path.join(root, 'awesome-design-md');
  fs.mkdirSync(path.join(designMd, 'design-md', 'stripe'), { recursive: true });
  fs.writeFileSync(path.join(designMd, 'design-md', 'stripe', 'DESIGN.md'), '# Stripe');
  fs.writeFileSync(path.join(designMd, 'README.md'),
    '- [**Stripe**](https://getdesign.md/stripe/design-md) - Payments infrastructure. Indigo gradients\n- [**Ghost**](https://getdesign.md/ghost/design-md) - Missing file is skipped\n');

  const pack = buildModernReferencePack('Checkout with a bottom sheet picker, payments like Stripe', { openUiPath: openUi, designMdPath: designMd });
  assert.equal(pack.interactionReferences.configured, true);
  assert.equal(pack.interactionReferences.entries[0].code, '1111111111');
  assert.ok(!pack.interactionReferences.entries.some((e) => e.code === '2222222222'), 'unrelated shimmer clip must not match');
  assert.equal(pack.interactionReferences.entries[0].recording, 'https://github.com/21ar/open-ui/blob/main/library/by-app/X/shots/1111111111/video.mp4');
  assert.equal(pack.brandDesignSystems.totalEntries, 1);
  assert.equal(pack.brandDesignSystems.entries[0].brand, 'Stripe');
  assert.equal(pack.brandDesignSystems.entries[0].namedInBrief, true);
  assert.match(pack.brandDesignSystems.rule, /Never give a client another brand/);

  const hyphen = buildModernReferencePack('An add-to-order sheet-picker', { openUiPath: openUi, designMdPath: designMd });
  assert.ok(hyphen.interactionReferences.queryTokens.includes('picker'), 'hyphenated brief words must be split into searchable words');
  assert.equal(hyphen.interactionReferences.entries[0]?.code, '1111111111');

  const bare = buildModernReferencePack('Checkout flow', { openUiPath: '', designMdPath: path.join(root, 'nope') });
  assert.equal(bare.interactionReferences.configured, false);
  assert.equal(bare.brandDesignSystems.configured, false);
});

test('R-15 Error pages cannot count as benchmarks', { skip: !browser }, async t => {
  const server = createServer((req, res) => {
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end('<h1>Missing page</h1>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const result = await benchmarkSites([`http://127.0.0.1:${server.address().port}/missing`]);
  assert.equal(result.sites[0].status, 404);
  assert.deepEqual([result.ok, result.succeeded, result.sites[0].ok], [false, 0, false]);
});

function brandLibrary(t, names) {
  const dir = makeTempDir(t, 'mira-brands-');
  const rows = names.map(name => {
    const slug = name.toLowerCase().replaceAll(' ', '-');
    const folder = path.join(dir, 'design-md', slug);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'DESIGN.md'), '# ' + name);
    return `- [**${name}**](https://getdesign.md/${slug}/design-md) - Guidelines`;
  });
  fs.writeFileSync(path.join(dir, 'README.md'), rows.join('\n'));
  return dir;
}

test('DESIGN.md briefs route to the existing reference card', () => {
  assert.ok(routeCards('Create DESIGN.md from our product').some(c => c.id === '14'));
});

test('UI Skills resolves catalog aliases once and enriches existing brand matches', t => {
  const designMdPath = brandLibrary(t, ['Vercel']);
  const pack = buildModernReferencePack('Vercel create DESIGN.md', { designMdPath });
  assert.equal(pack.uiSkills[0].slug, 'ibelick/create-design-md');
  const vercel = pack.brandDesignSystems.entries.filter(e => e.brand === 'Vercel');
  assert.equal(vercel.length, 1);
  assert.ok(vercel[0].file);
  assert.equal(vercel[0].sourceUrl, 'https://vercel.com/design.md');
  const alias = buildModernReferencePack('accesslint/link-purpose accesslint/use-of-color', { designMdPath: '' });
  assert.equal(alias.uiSkills.filter(e => e.slug.startsWith('accesslint/')).length, 1);
  assert.deepEqual(buildModernReferencePack('how it works').uiSkills, []);
  const id = 'vercel/next-cache-components-optimizer';
  assert.deepEqual(buildModernReferencePack(id).uiSkills.map(s => s.slug), [id]);
  assert.equal(buildModernReferencePack('Apple design').uiSkills.length, 1);
  assert.equal(buildModernReferencePack('Atlassian', { designMdPath: '' }).brandDesignSystems.entries[0].brand, 'Atlassian');
});

test('R-16 Brand lookup matches full names across punctuation and spaces', t => {
  const names = ['Hugging Face', 'Saint Laurent', 'The Verge'];
  const designMdPath = brandLibrary(t, [...names, 'Face', 'Verge', 'Line']);
  const pack = buildModernReferencePack('Compare Hugging-Face, Saint Laurent and The.Verge online', { designMdPath });
  const named = pack.brandDesignSystems.entries.filter(e => e.namedInBrief).map(e => e.brand);
  for (const name of names) assert.ok(named.includes(name), name);
  assert.ok(!named.includes('Line'));
});

test('R-17 Keep short interaction terms and apply the pack limit to both libraries', t => {
  const root = brandLibrary(t, ['Stripe', 'Square']);
  fs.mkdirSync(path.join(root, 'guides'));
  fs.writeFileSync(path.join(root, 'guides', 'index.json'), JSON.stringify({ entries: { a: 'a.md', b: 'b.md' } }));
  for (const name of ['a', 'b']) fs.writeFileSync(path.join(root, name + '.md'), '# 3D carousel');
  const pack = buildModernReferencePack('3D carousel like Stripe or Square', {
    industry: 'saas', openUiPath: root, designMdPath: root, limit: 1,
  });
  assert.deepEqual([pack.interactionReferences.queryTokens.includes('3d'),
    pack.interactionReferences.entries.length, pack.brandDesignSystems.entries.length], [true, 1, 1]);
});

test('R-18 Android briefs prioritize Android reference searches', () => {
  const platforms = (brief, industry) => buildModernReferencePack(brief, { industry })
    .mobbinAndGalleries.mobbinMcp.queries.map(q => q.platform);
  assert.deepEqual(platforms('Android bottom sheet picker'), ['android', 'android', 'web']);
  assert.equal(platforms('Bottom sheet picker', 'mobile-android')[0], 'android');
  assert.equal(platforms('iOS bottom sheet picker')[0], 'ios');
});
