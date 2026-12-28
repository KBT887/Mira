/**
 * Portable Creative Brief & Private Job Scaffold Builder for any human or LLM.
 * Turns any 1-line prompt into a focused, budget-safe brief combining:
 *   - Detected industry & required primary-source research checks
 *   - cards/core.md systematic process & slop bans
 *   - Top 2 domain Playbook Cards (cards/01..13)
 *   - Top 6-8 independently verified master video lessons with direct YouTube links
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './evidence.mjs';
import { selectLessons, inferIndustry } from './select.mjs';

export const CARDS_DIR = path.join(REPO_ROOT, 'cards');

const CARD_ROUTES = [
  { id: '13', label: 'Niche & Competitor Due Diligence', re: /\b(bar|restaurant|cafe|bakery|shop|store|salon|barber|clinic|gym|hotel|venue|local|client|competitor|niche|research|photo|photography|real place|maps)\b/i },
  { id: '12', label: 'Logo Concept & Direction Thinking', re: /\b(logo|mark|wordmark|monogram|emblem|brand identity|rebrand|favicon|naming)\b/i },
  { id: '11', label: 'Niche Font Selection & Multi-Font Blending', re: /\b(font|typeface|typography|serif|sans|pairing|blend|type scale|kerning|headline)\b/i },
  { id: '01', label: 'Three.js, WebGL & Spatial Craft', re: /\b(three\.?js|webgl|3d|shader|glsl|canvas|spatial|globe|r3f)\b/i },
  { id: '03', label: 'iOS App Craft & Apple HIG', re: /\b(ios|iphone|ipad|swiftui|apple|hig|tab bar|detent|dynamic type|testflight)\b/i },
  { id: '04', label: 'Android App Craft & Material 3', re: /\b(android|material 3|material you|kotlin|compose|hct|pixel)\b/i },
  { id: '02', label: 'Buttons, Micro-Interactions & Motion Physics', re: /\b(button|micro-?interaction|motion|animation|spring|hover|transition|modal|popover|drawer|loading|spinner)\b/i },
  { id: '07', label: 'Awwwards & Outside-the-Box Art Direction', re: /\b(awwwards|award|editorial|portfolio|agency|outside the box|art direction|hero|landing page|showcase|creative)\b/i },
  { id: '08', label: 'Logo-to-System Walkthrough', re: /\b(brand system|walkthrough|scenarios|lockup|guidelines|brand sheet)\b/i },
  { id: '06', label: 'UX Laws & Must-Haves', re: /\b(ux|usability|checkout|booking|form|onboarding|signup|flow|navigation|accessibility|wcag|keyboard|plumber|contractor|field)\b/i },
  { id: '05', label: 'Universal UI Must-Haves', re: /\b(ui|dashboard|table|card|contrast|spacing|hierarchy|dark mode|light mode|screen|layout|redesign)\b/i },
];

export function listCards(cardsDir = CARDS_DIR) {
  if (!fs.existsSync(cardsDir)) return [];
  return fs.readdirSync(cardsDir)
    .filter((f) => f.endsWith('.md') && f !== 'CONTEXT.md')
    .sort()
    .map((f) => {
      const id = f.replace(/\.md$/, '');
      const full = path.join(cardsDir, f);
      const content = fs.readFileSync(full, 'utf8').trim();
      const firstLine = content.split(/\r?\n/)[0].replace(/^#+\s*/, '');
      return { id, file: `cards/${f}`, title: firstLine, chars: content.length };
    });
}

export function routeCards(brief, { maxCards = 2, cardsDir = CARDS_DIR } = {}) {
  const text = String(brief || '');
  const picked = [];
  for (const r of CARD_ROUTES) {
    if (r.re.test(text)) {
      const p = path.join(cardsDir, `${r.id}.md`);
      if (fs.existsSync(p)) {
        picked.push({ id: r.id, label: r.label, content: fs.readFileSync(p, 'utf8').trim() });
      }
      if (picked.length >= maxCards) break;
    }
  }
  for (const fallbackId of ['13', '05', '06']) {
    if (picked.length >= maxCards) break;
    if (picked.some((c) => c.id === fallbackId)) continue;
    const p = path.join(cardsDir, `${fallbackId}.md`);
    if (fs.existsSync(p)) {
      const meta = CARD_ROUTES.find((r) => r.id === fallbackId) || { label: `Card ${fallbackId}` };
      picked.push({ id: fallbackId, label: meta.label, content: fs.readFileSync(p, 'utf8').trim() });
    }
  }
  return picked.slice(0, maxCards);
}

export function buildPortableBrief({
  brief = '',
  stage = 'direction',
  industry = '',
  topics = [],
  maxCards = 2,
  lessonLimit = 8,
  evidenceDir,
  cardsDir = CARDS_DIR,
} = {}) {
  const resolvedIndustry = industry || inferIndustry(brief);
  const corePath = path.join(cardsDir, 'core.md');
  const core = fs.existsSync(corePath) ? fs.readFileSync(corePath, 'utf8').trim() : '';
  const cards = routeCards(brief, { maxCards, cardsDir });
  const selected = selectLessons({
    brief,
    stage,
    industry: resolvedIndustry,
    topics,
    limit: lessonLimit,
    evidenceDir,
  });

  const md = [];
  md.push(`# Mira Creative Brief`);
  md.push('');
  md.push(`- **Prompt:** ${brief || '(unspecified)'}`);
  md.push(`- **Inferred industry:** \`${resolvedIndustry}\``);
  md.push(`- **Stage:** \`${stage}\``);
  md.push(`- **Routed cards:** ${cards.map((c) => `\`cards/${c.id}.md\` (${c.label})`).join(', ')}`);
  md.push(`- **Verified lessons matched:** ${selected.count} (from 853 independently audited lessons across 287 videos)`);
  md.push('');
  if (core) {
    md.push('---');
    md.push(core);
    md.push('');
  }
  for (const c of cards) {
    md.push('---');
    md.push(`## Routed Playbook Card ${c.id}: ${c.label}`);
    md.push('');
    md.push(c.content);
    md.push('');
  }
  md.push('---');
  md.push('## Verified Master Lessons for This Brief');
  md.push('');
  for (const l of selected.lessons) {
    md.push(`- **\`${l.lessonId}\`** ([${l.title}](${l.url}) @ \`${l.at}\` | \`${l.topic}\`):`);
    md.push(`  - **When:** ${l.when}`);
    md.push(`  - **Do:** ${l.do}`);
    md.push(`  - **Check:** ${l.check}`);
  }
  md.push('');
  md.push('---');
  md.push('## Required Gates Before Finishing');
  md.push('1. `node _tools/mira.mjs check-direction <private-job.json>`');
  md.push('2. `node _tools/mira.mjs check-creation <private-job.json>`');
  md.push('3. `node _tools/mira.mjs check-review <private-job.json>`');

  return {
    brief,
    stage,
    industry: resolvedIndustry,
    routedCards: cards.map((c) => c.id),
    lessonIds: selected.lessons.map((l) => l.lessonId),
    markdown: md.join('\n'),
  };
}

export function createJobTemplate({ brief = '', industry = '', evidenceDir } = {}) {
  const resolvedIndustry = industry || inferIndustry(brief);
  const selected = selectLessons({ brief, stage: 'direction', industry: resolvedIndustry, limit: 3, evidenceDir });
  const isPlace = ['place', 'hospitality', 'retail'].includes(resolvedIndustry);
  const isTool = ['trade', 'mobile-ios', 'mobile-android', 'mobile', 'saas'].includes(resolvedIndustry);

  return {
    industry: resolvedIndustry,
    brief: brief || 'Describe the real assignment here',
    direction: {
      peopleProblem: '',
      nextDecision: '',
      sources: [
        { url: '', observedAt: new Date().toISOString().slice(0, 10), observation: '', status: 'verified' },
        { url: '', observedAt: new Date().toISOString().slice(0, 10), observation: '', status: 'verified' },
      ],
      ...(isPlace ? {
        placeCheck: {
          mapsChecked: false,
          satelliteChecked: false,
          streetViewDate: '',
          currentTenantConfirmed: false,
          stockUsedAsPlaceProof: false,
          entranceObserved: false,
          interiorObserved: false,
          offeringsAndHoursVerified: false,
        },
      } : {}),
      ...(isTool ? {
        toolCheck: {
          realComplaints: [],
          interruptionRecoveryPlan: '',
          unverifiedAutomationPromised: false,
        },
      } : {}),
      competitors: [
        { name: '', barObserved: '', gapToBeat: '' },
        { name: '', barObserved: '', gapToBeat: '' },
        { name: '', barObserved: '', gapToBeat: '' },
        { name: '', barObserved: '', gapToBeat: '' },
        { name: '', barObserved: '', gapToBeat: '' },
      ],
      thesis: '',
      swapTestPassed: false,
      paletteOrigin: '',
      appliedLessons: selected.lessons.map((l) => ({
        lessonId: l.lessonId,
        choice: '',
        rejected: '',
        test: l.check,
      })),
    },
    creation: {
      author: 'mira',
      isNewBrand: resolvedIndustry === 'brand',
      roughs: [
        { name: 'A', skeleton: '', greySkeletonChecked: false },
        { name: 'B', skeleton: '', greySkeletonChecked: false },
        { name: 'C', skeleton: '', greySkeletonChecked: false },
      ],
      viewports: {
        '320': { checked: false, horizontalOverflowPx: 0 },
        '390': { checked: false, horizontalOverflowPx: 0 },
        '1440': { checked: false, horizontalOverflowPx: 0 },
      },
      contrast: { minTextRatio: 0, minUiRatio: 0 },
      typography: { families: [] },
      interactiveStates: { hover: false, focus: false, loading: false, empty: false, error: false, done: false },
      reducedMotionChecked: false,
      slopFlags: {},
    },
    review: {
      reviewer: '',
      cold390FirstChecked: false,
      firstThingSeen: '',
      purposeUnderstood: '',
      nextActionObvious: '',
      factsVerifiedAgainstSources: false,
      blindBenchmarkDone: false,
      looksMachineMade: false,
      findings: [],
      promotedPreferences: [],
      verdict: 'pending',
    },
  };
}
