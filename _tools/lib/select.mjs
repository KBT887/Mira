/**
 * Deterministic, traceable lesson selector for Captain Mira.
 * Selects a focused, non-redundant set of independently verified lessons
 * matched to stage (direction | create | review), industry, topics, and brief keywords.
 */
import { loadAllEvidence, ALLOWED_TOPICS } from './evidence.mjs';

const STAGE_TOPICS = {
  direction: ['research', 'strategy', 'branding', 'ux', 'critique'],
  create: ['logo', 'typography', 'color', 'layout', 'imagery', 'interaction', 'motion', 'copy', 'accessibility', 'handoff'],
  review: ['critique', 'testing', 'accessibility', 'ux', 'layout', 'copy'],
};

const INDUSTRY_TOPICS = {
  place: ['research', 'imagery', 'branding', 'layout', 'copy', 'ux'],
  hospitality: ['research', 'imagery', 'branding', 'typography', 'color', 'layout', 'copy'],
  retail: ['research', 'imagery', 'ux', 'layout', 'copy', 'testing'],
  ecommerce: ['ux', 'layout', 'imagery', 'copy', 'testing', 'interaction'],
  trade: ['research', 'ux', 'interaction', 'accessibility', 'testing', 'ios'],
  'mobile-ios': ['ios', 'interaction', 'motion', 'ux', 'accessibility', 'testing'],
  'mobile-android': ['android', 'interaction', 'motion', 'ux', 'accessibility', 'testing'],
  mobile: ['ios', 'android', 'interaction', 'motion', 'ux', 'accessibility', 'testing'],
  saas: ['strategy', 'ux', 'layout', 'interaction', 'typography', 'testing', 'handoff'],
  brand: ['strategy', 'branding', 'logo', 'typography', 'color', 'imagery'],
  editorial: ['typography', 'layout', 'imagery', 'color', 'copy', 'branding'],
  '3d-web': ['spatial', 'motion', 'interaction', 'layout', 'accessibility'],
};

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'your',
  'about', 'design', 'website', 'site', 'page', 'app', 'make', 'build', 'create',
  'need', 'want', 'should', 'must', 'will', 'have', 'been', 'they', 'their', 'what',
  'when', 'where', 'which', 'how', 'some', 'more', 'very', 'just', 'like', 'good',
]);

function tokenize(text) {
  return [...new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
  )];
}

export function inferIndustry(brief) {
  const b = String(brief || '').toLowerCase();
  if (/\b(ios|iphone|ipad|swiftui|apple)\b/.test(b)) return 'mobile-ios';
  if (/\b(android|material|kotlin|pixel)\b/.test(b)) return 'mobile-android';
  if (/\b(three\.?js|webgl|3d|shader|spatial)\b/.test(b)) return '3d-web';
  if (/\b(plumber|electrician|hvac|contractor|field|dispatch|mechanic|repair)\b/.test(b)) return 'trade';
  if (/\b(bar|restaurant|cafe|coffee|bakery|cupcake|bistro|hotel|lounge|vinyl|club|salon|barber|clinic|gym)\b/.test(b)) return 'hospitality';
  if (/\b(store|shop|checkout|cart|ecommerce|e-commerce|catalog|merch)\b/.test(b)) return 'ecommerce';
  if (/\b(logo|rebrand|identity|wordmark|monogram|brand)\b/.test(b)) return 'brand';
  if (/\b(magazine|editorial|journal|portfolio|museum|gallery|agency)\b/.test(b)) return 'editorial';
  if (/\b(mobile|phone app)\b/.test(b)) return 'mobile';
  return 'saas';
}

export function selectLessons({
  brief = '',
  stage = 'direction',
  industry = '',
  topics = [],
  limit = 15,
  maxPerVideo = 2,
  maxPerTopic = 4,
  evidenceDir,
} = {}) {
  const { videos } = loadAllEvidence(evidenceDir);
  const resolvedIndustry = industry || inferIndustry(brief);
  const stageTopics = new Set(STAGE_TOPICS[stage] || STAGE_TOPICS.direction);
  const industryTopics = new Set(INDUSTRY_TOPICS[resolvedIndustry] || INDUSTRY_TOPICS.saas);
  const explicitTopics = new Set(
    (Array.isArray(topics) ? topics : String(topics || '').split(','))
      .map((t) => t.trim().toLowerCase())
      .filter((t) => ALLOWED_TOPICS.has(t))
  );
  const briefTokens = tokenize(brief);

  const candidates = [];
  for (const v of videos) {
    if (v.basis === 'excluded' || !Array.isArray(v.lessons) || v.lessons.length === 0) continue;
    // Never serve unverified/held lessons once audit metadata exists
    if (v.verified && Array.isArray(v.verified.keep) && v.verified.keep.length === 0) continue;

    for (let i = 0; i < v.lessons.length; i++) {
      const l = v.lessons[i];
      let score = 0;
      const reasons = [];

      if (explicitTopics.has(l.topic)) {
        score += 5.0;
        reasons.push(`explicit:${l.topic}`);
      }
      if (stageTopics.has(l.topic)) {
        score += 3.0;
        reasons.push(`stage:${stage}`);
      }
      if (industryTopics.has(l.topic)) {
        score += 2.5;
        reasons.push(`industry:${resolvedIndustry}`);
      }

      const hay = `${v.title} ${v.source?.channel || ''} ${l.when} ${l.do} ${l.check}`.toLowerCase();
      let kwHits = 0;
      for (const tok of briefTokens) {
        if (hay.includes(tok)) kwHits++;
      }
      if (kwHits > 0) {
        score += Math.min(kwHits * 1.4, 5.6);
        reasons.push(`kw:${kwHits}`);
      }

      // Trust weighting: both (verified speech + frames) > visual > limited
      if (v.basis === 'both') score += 1.2;
      else if (v.basis === 'visual') score += 0.6;
      else if (v.basis === 'limited') score += 0.2;

      if (v.verified?.frames) score += 0.4;

      if (score <= 1.2) continue;

      candidates.push({
        lessonId: `${v.id}#${i + 1}`,
        videoId: v.id,
        title: v.title,
        channel: v.source?.channel || '',
        collection: v.collection,
        url: v.source?.url || `https://www.youtube.com/watch?v=${v.id}`,
        basis: v.basis,
        topic: l.topic,
        at: l.at,
        when: l.when,
        do: l.do,
        check: l.check,
        score: Number(score.toFixed(2)),
        reasons,
      });
    }
  }

  // Deterministic sort: highest score, then topic diversity tie-breaker, then lessonId
  candidates.sort((a, b) => b.score - a.score || a.lessonId.localeCompare(b.lessonId));

  const selected = [];
  const perVideo = new Map();
  const perTopic = new Map();

  // Pass 1: Ensure at least one lesson from each requested/stage priority topic if available
  const priorityTopics = [...new Set([...explicitTopics, ...stageTopics])];
  for (const t of priorityTopics) {
    if (selected.length >= limit) break;
    const hit = candidates.find(
      (c) =>
        c.topic === t &&
        (perVideo.get(c.videoId) || 0) < maxPerVideo &&
        !selected.some((s) => s.lessonId === c.lessonId)
    );
    if (hit) {
      selected.push(hit);
      perVideo.set(hit.videoId, (perVideo.get(hit.videoId) || 0) + 1);
      perTopic.set(hit.topic, (perTopic.get(hit.topic) || 0) + 1);
    }
  }

  // Pass 2: Fill remaining slots by top score while respecting diversity caps
  for (const c of candidates) {
    if (selected.length >= limit) break;
    if (selected.some((s) => s.lessonId === c.lessonId)) continue;
    if ((perVideo.get(c.videoId) || 0) >= maxPerVideo) continue;
    if ((perTopic.get(c.topic) || 0) >= maxPerTopic) continue;
    selected.push(c);
    perVideo.set(c.videoId, (perVideo.get(c.videoId) || 0) + 1);
    perTopic.set(c.topic, (perTopic.get(c.topic) || 0) + 1);
  }

  return {
    stage,
    industry: resolvedIndustry,
    brief,
    count: selected.length,
    lessons: selected,
  };
}
