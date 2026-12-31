'use strict';

// Shared by the portable CLI and the host. No file or network access.
const { isKnownIndustry } = require('./research-profiles.mjs');

const STAGE_TOPICS = {
  research: ['research', 'strategy', 'testing', 'ux'],
  direction: ['research', 'strategy', 'branding', 'ux', 'critique'],
  create: ['logo', 'typography', 'color', 'layout', 'imagery', 'interaction', 'motion', 'copy', 'accessibility', 'handoff'],
  review: ['critique', 'testing', 'accessibility', 'ux', 'layout', 'copy'],
};

const INDUSTRY_TOPICS = {
  place: ['research', 'imagery', 'branding', 'layout', 'copy', 'ux'],
  hospitality: ['research', 'imagery', 'branding', 'typography', 'color', 'layout', 'copy'],
  retail: ['research', 'imagery', 'ux', 'layout', 'copy', 'testing'],
  ecommerce: ['ux', 'layout', 'imagery', 'copy', 'testing', 'interaction'],
  finance: ['research', 'strategy', 'ux', 'accessibility', 'layout', 'typography', 'interaction', 'testing', 'copy'],
  apparel: ['research', 'branding', 'imagery', 'typography', 'color', 'layout', 'copy', 'ux'],
  trade: ['research', 'ux', 'interaction', 'accessibility', 'testing', 'ios'],
  'mobile-ios': ['ios', 'interaction', 'motion', 'ux', 'accessibility', 'testing'],
  'mobile-android': ['android', 'interaction', 'motion', 'ux', 'accessibility', 'testing'],
  mobile: ['ios', 'android', 'interaction', 'motion', 'ux', 'accessibility', 'testing'],
  saas: ['strategy', 'ux', 'layout', 'interaction', 'typography', 'testing', 'handoff'],
  brand: ['strategy', 'branding', 'logo', 'typography', 'color', 'imagery'],
  editorial: ['typography', 'layout', 'imagery', 'color', 'copy', 'branding'],
  '3d-web': ['spatial', 'motion', 'interaction', 'layout', 'accessibility'],
  unfamiliar: ['research', 'strategy', 'ux', 'testing', 'accessibility'],
};

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'your',
  'about', 'design', 'website', 'site', 'page', 'app', 'make', 'build', 'create',
  'need', 'want', 'should', 'must', 'will', 'have', 'been', 'they', 'their', 'what',
  'when', 'where', 'which', 'how', 'some', 'more', 'very', 'just', 'like', 'good',
  'home', 'new', 'who', 'why', 'without', 'during', 'through', 'between',
  'plan', 'improve', 'can', 'while', 'before', 'after', 'our', 'keep', 'get', 'use', 'uses',
]);

const GENERIC_BRIEF_WORDS = new Set([
  ...STOPWORDS,
  'my', 'our', 'its', 'it', 'thing', 'things', 'stuff', 'something', 'anything',
  'cool', 'nice', 'clean', 'cleaner', 'better', 'best', 'modern', 'sleek', 'fresh',
  'fresher', 'pretty', 'awesome', 'great', 'amazing', 'pop', 'vibe', 'vibes', 'look',
  'looking', 'feel', 'feeling', 'redesign', 'update', 'improve', 'fix', 'change',
  'polish', 'refresh', 'web', 'project', 'product', 'new', 'simple', 'basic',
]);

const UNDERSTANDING_QUESTIONS = [
  'What exactly is being created (product, page, screen, mark, or flow)?',
  'Who is the real audience and in what context will they use it?',
  'What specific problem or friction exists today?',
  'What outcome or action should the user be able to complete?',
  'What real facts, assets, constraints, or primary sources are still missing?',
  'How will we objectively verify that the finished design succeeded?',
];

const IOS = /\b(ios|iphone|ipad|swiftui|apple hig|dynamic type|testflight)\b/i;
const ANDROID = /\b(android|material (?:design|3|you)|kotlin|jetpack compose|hct)\b/i;
const NATIVE_FRAMEWORK = /\b(?:react native(?! web\b)|expo (?:app|application|router|screen|project))\b/i;
const MOBILE = /\b(mobile(?![-\s](?:first|responsive|web|site|page|layout|view|friendly|browser|guide))|phone app|smartphone|native app|cross-platform app)\b/i;
const WEB = /\b(web|website|site|landing page|browser)\b/i;
const PLACE = /\b(bar|restaurant|cafe|coffee|bakery|cupcake|bistro|hotel|lounge|vinyl|club|salon|barber|barbershop|clinic|gym|venue|pizzeria|brewery|winery|diner|pub|spa)\b/i;
const SPATIAL = /\b(three\.?js|webgl|3d|shader|glsl|spatial|globe|r3f)\b/i;
const TRADE = /\b(plumber|plumbing|electrician|electrical|hvac|contractor|roofer|roofing|carpenter|landscap(?:er|ing)|handyman|field (?:work|service|jobs?)|dispatch|mechanic|auto repair|repair shop|locksmith|pest control)\b/i;
const FINANCE = /\b(bank|banking|fintech|wallet|budget|budgeting|payments?|ledger|accounting|invoice|invoicing|payroll|treasury|trading|brokerage|wealth|mortgage|credit union|neobank|crypto|defi|expense tracker|financial)\b/i;
const APPAREL = /\b(clothing|apparel|fashion|streetwear|garments?|lookbook|sneakers?|footwear|outerwear|knitwear|denim|menswear|womenswear|atelier|hoodies?|t-?shirts?|ready-to-wear|couture)\b/i;
const BRAND = /\b(logo|rebrand|identity|wordmark|monogram|emblem|brand|favicon|naming)\b/i;
const LOGO = /\b(logo|wordmark|monogram|emblem|favicon|(?:brand|visual) identity)\b/i;
const KEPT_LOGO = /\b(?:keep|keeping|existing|current|our|their|same)\s+(?:\w+\s+)?(?:logo|wordmark|monogram|emblem|favicon|(?:brand|visual) identity)\b/i;
// "Redesign our logo" is new logo work. Only clear redo words count, and only when "logo" ends the phrase:
// "update our logo" or "redesign our logo placement" keeps the mark, and so does a "no" or "without" earlier in the clause.
const REDO_LOGO = /(?<!\b(?:no|not|never|cannot|dont|\w+n['’]t|without|avoid|skip|instead of|rather than)\b[^.,;:!?]*)\b(?:redesign|redraw|refresh|replac|modernis|moderniz|rework)(?:e|ing)?\s+(?:of\s+)?(?:our|their|my|the|existing|current)\s+(?:(?!(?:keep|keeping|with|using|same|and|but)\b)\w+\s+){0,2}(?:logo|wordmark|monogram|emblem|favicon|(?:brand|visual) identity)(?=\s*(?:$|[,.;:!?)]|(?:for|and|to|so|because|while|too)\b))/i;
const STORE = /\b(store|shop|checkout|cart|ecommerce|e-commerce|catalog|merch)\b/i;
const RESEARCH = /\b(stage 0|competitors?|niche|research|maps|due diligence)\b/i;
const MODERN_REFS = /\b(mobbin|scrap(?:e|ing|ling)|firecrawl|ui librar(?:y|ies)|shadcn|react\s?bits|21st\.dev|bencho|design library|design[.-]md|ui[ -]skills|reference galler(?:y|ies)|benchmark(?:ing)?|modern reference)\b/i;
const GUIDE = /\b(field guide|reference guide|almanac|atlas|encyclopedia)\b|(?:^|\b(?:design|write|create|make|build) )(?:an? |the )?(?:short |visual |interactive )*guide to\b/i;
const SHOP_ACTION = /\b(?:can|lets? \w+) (?:(?:fill|build|customi[sz]e|assemble|edit) (?:a |an |my |your |their |our |the )?(?:own )?(?:box|bundle|basket|cart|order)|(?:change|edit) (?:my |your |their |our |the )?(?:picks|selections))\b/i;
const EDITORIAL = /\b(astronomy|moon|lunar|star chart|constellations?|planets?|science|scientific|biology|botany|geology|ornithology|wildlife|ecology|magazine|editorial|journal|portfolio|museum|gallery|agency|article|docs|documentation|publication|newspaper|essay|handbook|manual|archive)\b/i;
const SAAS = /\b(saas|dashboard|workspace|crm|erp|workflow|software|b2b|pricing|billing|subscription|analytics|admin panel|portal|kanban|project management|helpdesk|ticketing|onboarding|signup|sign-up|form|email field|input field|searchbar|navbar|sidebar|tabbar|toolbar|settings|data table|modal|popover|drawer|dropdown|ui component|web app|app tool|productivity tool|developer tool|devtool|api)\b/i;
const SURFACE = /\b(app|dashboard|ui|tool|form|checkout|workflow|booking|navigation|screen|table|settings)\b/i;

const COMMERCE_BRIEF = /\b(pricing|prices?|checkout|shop|shopping|store|buy|buying|purchase|subscribe|subscription|cart|rental|upsell|ecommerce|e-commerce|billing|plan|plans|tier|tiers)\b/i;
const COMMERCE_LESSON = /\b(rental|checkout|buyers?|cart|pricing|prices?|signup|sign-up|sales|booking|purchase|upsell|subscription|paywall|conversion funnel|add to cart)\b/i;
const PURE_SOFTWARE = new Set(['saas', 'finance', 'mobile', 'mobile-ios', 'mobile-android', '3d-web']);
const PLATFORMS = new Set(['mobile', 'mobile-ios', 'mobile-android', '3d-web']);
const PLACE_BRIEF = /\b(storefront|street view|restaurant|cafe|coffee|bakery|bar|dining|venue|hotel|salon|barber|shopfront|physical location|food menu|cocktail menu)\b/i;
const STOREFRONT_LESSON = /\b(storefront|street view|exterior entrance|curb appeal|cocktail menu|food menu|restaurant menu|dining room|seating photo|walk-in|shopfront|brick[- ]and[- ]mortar)\b/i;
const MARK_CHANGE_LESSON = /\b(?:replace|rebuild|redesign|redraw|refresh|rework)\s+(?:\w+\s+){0,3}(?:logo|wordmark|monogram|emblem|favicon|identity)\b/i;

function normalize(text) {
  return String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\bapple human interface guidelines\b/g, 'apple hig')
    .replace(/\b(tab|navigation|nav|progress|search|tool|action|status|side|menu|filter) bar\b/g, '$1bar');
}

// A missing surface is background when the following request names a native
// deliverable. "Create one that promotes our app" still refers to the site.
function surfaceText(brief) {
  let b = normalize(brief);
  if (![IOS, ANDROID, MOBILE, NATIVE_FRAMEWORK].some(re => re.test(b))) return b;
  const missing = /\b(?:no|without)\s+(?:an?\s+)?(?:mobile app|web\s*site|site)\b/.exec(b);
  if (missing) {
    const request = /\b(?:design|build|create|develop|make|needs?|wants?)\s+([^.,;!?]+)/.exec(b.slice(missing.index));
    const target = request?.[1].split(/\b(?:one|that|to|but|not|without|with)\b/, 1)[0] || '';
    const app = MOBILE_DELIVERABLE.exec(target) || NATIVE_FRAMEWORK.exec(target);
    if (app && !WEB.test(target.slice(0, app.index))) {
      const start = missing.index + request.index;
      const background = b.slice(missing.index, start).replace(/\b(?:mobile app|web\s*site|site)\b/g, '');
      b = b.slice(0, missing.index) + background + b.slice(start);
    }
  }
  if (WEB.test(b)) {
    b = b.replace(/(?<!\b(?:has|have|had|with|operates?|operating)\s+)\b(?:no|not|without|instead of|rather than)\s+(?:(?:a|an|the)\s+)?(?:native|mobile|iphone|ipad|ios|android|react native|expo)\s+app\b/g, '');
  }
  return b.replace(/(?<!\b(?:has|have|had|with|operates?|operating)\s+)\b(?:no|not|without|instead of|rather than)\s+(?:(?:a|an|the)\s+)?(?:mobile[-\s]+)?(?:web(?:\s*(?:site|page|app))?|browser|site|landing page|safari|chrome)\b(?!\s+yet\b)/g, '');
}

function inferIndustry(brief, medium) {
  const b = surfaceText(brief);
  if (!b.trim()) return 'unfamiliar';
  // A logo for a bakery is brand work. A bakery website that also needs a logo is still a venue.
  if (makesLogo(b) && ![IOS, ANDROID, MOBILE, WEB, SURFACE, SPATIAL].some(re => re.test(b))) return 'brand';
  const browser = browserOnly(b, medium);
  if (!browser && IOS.test(b)) return ANDROID.test(b) ? 'mobile' : 'mobile-ios';
  if (!browser && ANDROID.test(b)) return 'mobile-android';
  if (SPATIAL.test(b)) return '3d-web';
  if (TRADE.test(b)) return 'trade';
  if (PLACE.test(b)) return 'hospitality';
  if (APPAREL.test(b)) return 'apparel';
  if (FINANCE.test(b)) return 'finance';
  if (STORE.test(b)) return 'ecommerce';
  if (BRAND.test(b)) return 'brand';
  if (GUIDE.test(b) || EDITORIAL.test(b)) return 'editorial';
  if (!browser && (MOBILE.test(b) || NATIVE_FRAMEWORK.test(b)) && !WEB.test(b)) return 'mobile';
  if (SAAS.test(b)) return 'saas';
  return 'unfamiliar';
}

function makesLogo(brief) {
  const b = normalize(brief);
  return LOGO.test(b) && (REDO_LOGO.test(b) || !KEPT_LOGO.test(b));
}

function retainedMark(b) {
  return LOGO.test(b) && !needsBrandProof(b, '', 'heavy');
}

function newBusiness(brief) {
  const b = normalize(brief);
  if (/\bnew (?:\w+ )?brand\b/.test(b)) return true;
  // Limit the fiction cue to the business itself, not sample content elsewhere in the brief.
  const subject = b.match(/\b(?:fictional|fictitious|imaginary|invented|made[- ]up|invent|make up)\s+([\w-]+(?:\s+[\w-]+){0,4})/)?.[1]
    ?.split(/\b(?:for|on|to|with|existing|our)\b/)[0] || '';
  return PLACE.test(subject) || TRADE.test(subject) ||
    /\b(?:shop|store|bookstore|boutique|brand|business|company|studio|agency|startup|bank)\b/.test(subject);
}

function needsBrandProof(brief, industry, scope, lockedMark = false) {
  const b = normalize(brief);
  // Treat marks alike for proof only. An explicit redraw can refer to an existing logo.
  const mark = b.replace(/\b(?:wordmark|monogram|emblem|favicon|brand ?mark|mark|(?:brand |visual )?identity|branding|brand kit|brand guidelines)\b/g, 'logo')
    .replace(/\b(?:(?:have|has) no logo|no logo (?:yet|provided|supplied|attached)|(?:do not|don['’]?t|does not|doesn['’]?t) have (?:a )?logo)\b/g, '');
  const requestedMark = mark.replace(
    /\b(an?) (?:(?!(?:supplied|provided|attached|uploaded|existing|current|use|keep|reuse|retain|preserve|using|with|our|the|their|no|not|without|for|an?|logo)\b)[\w-]+,? ){1,3}logo\b/g,
    '$1 logo');
  const create = /(?<!\b(?:no|not|never|cannot|dont|\w+n['’]t|without|avoid|skip|instead of|rather than)\b[^.,;:!?]*)\b(?:design|create|draw|make) an? (?:new )?logo\b/;
  const request = /(?<!\b(?:no|not|never|cannot|dont|\w+n['’]t|without|avoid|skip|instead of|rather than)\b[^.,;:!?]*)\b(?:needs?|wants?|(?:design|make) (?:me|us|our \w+)|(?:build|create|design|make) (?:a )?(?:website|site|app) and) an? (?:new )?logo\b(?! (?:placement|spacing|size|alignment|alt text|provided|supplied|attached|uploaded)\b)/;
  if (REDO_LOGO.test(mark) || create.test(requestedMark) || (scope === 'heavy' && request.test(requestedMark))) return true;
  if (KEPT_LOGO.test(mark) ||
      /\b(?:no|not|never|don['’]?t|without|avoid|skip)\s+(?:\w+\s+){0,3}(?:logo|rebrand)\b/.test(mark) ||
      /\b(?:supplied|provided|attached|uploaded|preserve|retain|reuse|use|using)\s+(?:\w+,?\s+){0,3}logo\b/.test(mark) ||
      /\blogo\s+(?:(?:is|was|already|has been|i|we)\s+)?(?:supplied|provided|attached|uploaded|unchanged|placement|spacing|size|alignment|alt text)\b/.test(mark)) return false;
  if (/\b(?:new|(?:design|create|draw|make) (?:an?|the)) logo\b/.test(mark)) return true;
  if (scope !== 'heavy') return false;
  return makesLogo(b) || /\brebrand\b/.test(b) ||
    (!lockedMark && (newBusiness(b) || (industry === 'brand' && !WEB_DELIVERABLE.test(b) && !SURFACE.test(b))));
}

// A platform label must not hide the subject: an iPhone banking app still needs the finance checks.
function domainsFor(brief, industry) {
  if (!PLATFORMS.has(industry)) return [industry];
  const b = normalize(brief).replace(/\bon a (?:\w+ )?budget\b/g, '');
  const found = [['finance', FINANCE], ['apparel', APPAREL], ['ecommerce', STORE]].filter(([, re]) => re.test(b)).map(([id]) => id);
  // Same order as inferIndustry: editorial leads only when no other subject does.
  if (!found.length && ![TRADE, PLACE, BRAND].some(re => re.test(b)) && (GUIDE.test(b) || EDITORIAL.test(b))) found.push('editorial');
  return [industry, ...found];
}

function assessBriefClarity(brief) {
  const raw = String(brief || '').trim();
  const b = normalize(raw);
  const industry = inferIndustry(raw);
  if (!raw) {
    return {
      clear: false,
      industry,
      missingQuestions: [...UNDERSTANDING_QUESTIONS],
      reason: 'Brief is empty — clarify what is being created, for whom, and what problem it solves before designing.',
    };
  }
  const words = b.match(/[a-z0-9]{2,}/g) || [];
  const substantive = words.filter(w => !GENERIC_BRIEF_WORDS.has(w) && (w.length >= 3 || w === '3d' || w === 'ux'));
  const vaguePattern = /\b(my thing|my stuff|look cleaner|make it pop|make it better|something cool|something nice|build a cool site|design something)\b/i.test(b);
  if (industry === 'unfamiliar' && (substantive.length < 2 || (vaguePattern && substantive.length < 3))) {
    return {
      clear: false,
      industry,
      missingQuestions: [...UNDERSTANDING_QUESTIONS],
      reason: 'Brief is too vague or ambiguous — lacks a concrete subject, audience, and problem to solve.',
    };
  }
  if (substantive.length === 0) {
    return {
      clear: false,
      industry,
      missingQuestions: [...UNDERSTANDING_QUESTIONS],
      reason: 'Brief contains only generic design words without a concrete subject or task.',
    };
  }
  return {
    clear: true,
    industry,
    missingQuestions: [],
    reason: industry === 'unfamiliar'
      ? 'Brief names a concrete but unfamiliar domain — complete the Unfamiliar Industry Research Protocol before designing.'
      : `Brief identifies a concrete ${industry} task.`,
  };
}

function classifyBrief(brief, industry = inferIndustry(brief)) {
  const b = surfaceText(brief);
  const steering = [...new Set(b.match(/\b(bolder|quieter|distill|polish)\b/g) || [])];
  const rebuild = /\b(from scratch|rebuild|new (?:site|website|app|brand)|change direction|heavy slop|overhaul|rebrand)\b/.test(b);
  const tweak = /\b(tweak|typo|surgical|fix only|adjust only|just fix|only change|change only)\b|\b(fix|adjust|correct|change)\b.*\b(spacing|padding|contrast|overflow|margin|label|alignment|kerning|button|typo|font size|focus)\b/.test(b);
  const light = steering.length || /\b(light refresh|refine|clean up|preserve the layout|audit)\b/.test(b);
  const scope = rebuild ? 'heavy' : tweak ? 'tweak' : light ? 'light' : 'heavy';
  let mode;
  if (/\b(landing page|marketing site|campaign|sales page|promotion)\b/.test(b)) mode = 'persuade';
  else if (GUIDE.test(b) || /\b(docs|documentation|article|reader|reading|manual|knowledge base|longform)\b/.test(b)) mode = 'read';
  else if (SPATIAL.test(b) || /\b(immersive|editorial|portfolio|storytelling|showcase|exhibition)\b/.test(b)) mode = 'experience';
  else if (SURFACE.test(b) || /\bconfigurator\b/.test(b) || SHOP_ACTION.test(b)) mode = 'operate';
  else if (WEB.test(b) || ['hospitality', 'place', 'retail', 'ecommerce', 'brand'].includes(industry)) mode = 'persuade';
  else mode = ['editorial', '3d-web'].includes(industry) ? 'experience' : 'operate';
  return { scope, mode, steering };
}

// Give the card and lesson selectors the same vocabulary while preserving the original brief.
function frameworkTerms(brief) {
  return surfaceText(brief)
    .replace(/\bdon['\u2019]?t make me think\b/g, 'usability krug testing')
    .replace(/\b(?:the )?design of everyday things\b/g, 'usability don norman controls')
    .replace(/\blean ux\b/g, 'ux experiment behavior disprove')
    .replace(/^top design$/g, 'award web design')
    .replace(/\bsteve-jobs-design-review\b/g, 'design review');
}

function routeCardIds(brief, { stage = 'direction', industry, medium, maxCards = 2, outputs = requestedOutputs(brief) } = {}) {
  const b = frameworkTerms(brief);
  const ids = new Set();
  const add = id => ids.add(id);
  const research = stage === 'research' || RESEARCH.test(b);
  const review = stage === 'review';
  const place = PLACE.test(b) || ['place', 'hospitality', 'retail'].includes(industry);
  const browser = browserOnly(b, medium);
  const ios = !browser && (IOS.test(b) || industry === 'mobile-ios');
  const android = !browser && (ANDROID.test(b) || industry === 'mobile-android');
  const both = !browser && !ios && !android && (industry === 'mobile' ||
    ((MOBILE.test(b) || NATIVE_FRAMEWORK.test(b)) && inferMedium(brief, { industry, medium, outputs }) === 'mobile'));
  if (!review && !research) for (const output of outputs) add(output.card);
  if (MODERN_REFS.test(b)) add('14');
  if (research) add('13');
  if (/\b(master synthesis|master lessons|distillation)\b/.test(b)) add('09');
  if (/\b(critique|design review)\b/.test(b)) add('08');
  if (review) {
    if (/\b(walkthrough|presentation|scenarios|brand system)\b/.test(b)) add('08');
    add('05');
    add('06');
  }
  if (GUIDE.test(b) && !review) {
    if (stage === 'direction' && classifyBrief(b).scope === 'heavy') add('13');
    if (/\binteractive\b/.test(b)) add('02');
    add('11');
  }
  if (ios || both || (!android && /\b(apple[ -](style|design(?! awards?\b))|liquid glass)\b/.test(b))) add('03');
  if (android || both) add('04');
  if (place && stage === 'direction' && classifyBrief(b).scope === 'heavy') add('13');
  if (/\b(brand system|walkthrough|scenarios|lockup|guidelines|brand sheet)\b/.test(b)) add('08');
  if ((BRAND.test(b) || industry === 'brand') && (!retainedMark(b) || /\b(?:naming|rebrand)\b/.test(b))) add('12');
  if (SPATIAL.test(b) || industry === '3d-web') add('01');
  if (/\b(fonts?|typefaces?|typography|serif|sans|pairing|type scale|kerning|headline)\b/.test(b)) add('11');
  if (/\b(buttons?|micro-?interactions?|motion|animations?|choreograph(?:y|ing)?|stagger(?:ed)?|spring|hover|transitions?|modal|popover|drawer|gestures?|swipes?|drag(?:gable|ging)?|bottom[ -]sheets?|loading|spinner)\b/.test(b)) add('02');
  if (/\b(awwwards|award|editorial|portfolio|agency|outside[ -]the[ -]box|art direction|hero|landing page|showcase|creative)\b/.test(b)) add('07');
  if (/\b(ux|usability|checkout|booking|form|onboarding|signup|flow|navigation|accessibility|wcag|keyboard|plumber|contractor|field service|tabbar)\b/.test(b)) add('06');
  if (SURFACE.test(b) || /\b(contrast|spacing|layout|redesign|dark mode|light mode)\b/.test(b)) add('05');
  if (stage === 'direction' && classifyBrief(b).scope === 'heavy') add('13');
  add('05');
  add('06');
  return [...ids].slice(0, Math.max(0, maxCards));
}

// Canonicalize complete words, never substrings (e.g. "bar" in "sidebar").
const aliases = new Map();
for (const group of [
  'font fonts typeface typefaces typography', 'logo logos wordmark monogram',
  'color colors colour colours palette', 'image images photo photos photography imagery',
  'motion animation animations animate', 'button buttons cta', 'mobile phone smartphone',
  'android kotlin compose', 'ios iphone ipad swiftui', 'accessibility accessible a11y wcag',
  'checkout payment payments', 'booking reservation reservations', 'dashboard dashboards',
  'layout layouts', 'contrast legibility readability', 'spacing whitespace padding',
  'critique audit review', 'feedback usability ux', 'branding identity rebrand',
  'test tests testing', 'participant participants', 'filter filters filtering', 'form forms', 'chart charts',
  'spatial webgl 3d shaders shader', 'navigation navbar tabbar', 'research competitors competitor',
]) {
  const words = group.split(' ');
  for (const word of words) aliases.set(word, words[0]);
}

function tokens(text) {
  return (normalize(text).match(/[a-z0-9]{2,}/g) || [])
    .filter(w => !STOPWORDS.has(w) && (w.length >= 3 || w === '3d' || w === 'ux'))
    .map(w => aliases.get(w) || w);
}

function rankLessons(videos, {
  brief = '', stage = 'direction', industry = '', medium, topics = [],
  limit = 15, maxPerVideo = 2, maxPerTopic = 4,
} = {}) {
  const b = surfaceText(brief);
  const resolved = industry || inferIndustry(brief, medium);
  const explicit = new Set(String(topics).toLowerCase().split(',').map(t => t.trim()).filter(Boolean));
  const stageTopics = STAGE_TOPICS[stage] || STAGE_TOPICS.direction;
  const domain = INDUSTRY_TOPICS[resolved] || [];
  const query = new Set(tokens(frameworkTerms(brief)
    .replace(/\bmobile[- ]friendly\b/g, 'mobile')
    .replace(/\bbox of (?=\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|eleven\b|twelve\b)/g, '')));
  const retained = retainedMark(b);
  if (retained) query.delete('logo');
  const browser = browserOnly(b, medium);
  if (browser) {
    query.delete('ios');
    query.delete('android');
  }
  // Families seeking a service and directions to a place are not type or art direction cues.
  if (!query.has('font')) query.delete('families');
  if (!/\b(art|creative|visual|brand|identity|logo|design directions)\b/.test(b)) query.delete('directions');
  const guide = resolved === 'editorial' && GUIDE.test(brief);
  const interactive = guide && query.has('interactive');
  if (guide) {
    for (const word of tokens('chart data labels reading imagery')) query.add(word);
    if (interactive) for (const word of tokens('controls keyboard date picker')) query.add(word);
  }
  const nonCommercial = ['editorial', 'science', 'unfamiliar'].includes(resolved) || guide;
  const excludeCommerce = nonCommercial && !COMMERCE_BRIEF.test(b);
  const excludeStorefront = PURE_SOFTWARE.has(resolved) && !PLACE_BRIEF.test(b);

  const docs = [];
  const df = new Map();
  let total = 0;
  for (const v of videos) {
    if (v.basis === 'excluded' || !(v.verified?.frames ?? v.frames) || v.verified?.keep?.length === 0) continue;
    for (const [i, l] of (v.lessons || []).entries()) {
      const lessonBlob = [v.title, l.when, l.do, l.check].join(' ');
      if (retained && MARK_CHANGE_LESSON.test(lessonBlob)) continue;
      if (browser && !explicit.has(l.topic) && (l.topic === 'ios' || l.topic === 'android')) continue;
      if (excludeCommerce && !explicit.has(l.topic) && COMMERCE_LESSON.test(lessonBlob)) continue;
      if (excludeStorefront && !explicit.has(l.topic) && STOREFRONT_LESSON.test(lessonBlob)) continue;
      const terms = tokens(lessonBlob);
      const trigger = new Set(tokens(l.when));
      const tf = new Map();
      for (const t of terms) if (query.has(t)) tf.set(t, (tf.get(t) || 0) + 1);
      for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
      docs.push({ v, i, l, tf, trigger, length: terms.length });
      total += terms.length;
    }
  }
  // Unknown words alone cannot turn the default/unfamiliar domain into relevant evidence.
  const contextual = resolved === 'unfamiliar'
    ? query.size >= 3 && df.size > 0
    : Boolean(industry) || resolved !== 'saas' || SURFACE.test(b) || !query.size;
  const avg = total / docs.length || 1;
  const candidates = [];
  for (const { v, i, l, tf, trigger, length } of docs) {
    let bm25 = 0;
    for (const [t, freq] of tf) {
      const idf = Math.log(1 + (docs.length - df.get(t) + 0.5) / (df.get(t) + 0.5));
      // A lesson's stated use case is stronger evidence than a passing mention in its source title.
      bm25 += (trigger.has(t) ? 2 : 1) * idf * freq * 2.2 / (freq + 1.2 * (0.25 + 0.75 * length / avg));
    }
    const reasons = [];
    const requested = explicit.has(l.topic);
    const relevant = stageTopics.includes(l.topic) && domain.includes(l.topic);
    if (bm25 < 0.5 && !requested && !(contextual && relevant)) continue;
    let score = bm25;
    if (requested) { score += 5; reasons.push('explicit:' + l.topic); }
    if (stageTopics.includes(l.topic)) { score += 2; reasons.push('stage:' + stage); }
    if (domain.includes(l.topic)) { score += 2; reasons.push('industry:' + resolved); }
    if (bm25) reasons.push('bm25:' + bm25.toFixed(2));
    score += v.basis === 'both' ? 1 : v.basis === 'visual' ? 0.5 : 0;
    candidates.push({
      lessonId: v.id + '#' + (i + 1), videoId: v.id, title: v.title, collection: v.collection,
      channel: v.source?.channel || v.channel || '',
      url: v.source?.url || v.url || 'https://www.youtube.com/watch?v=' + v.id,
      basis: v.basis, topic: l.topic, at: l.at, when: l.when, do: l.do, check: l.check,
      score: Number(score.toFixed(2)), reasons,
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.lessonId.localeCompare(b.lessonId));
  const lessons = [];
  const available = c => lessons.length < limit && !lessons.includes(c)
    && lessons.filter(l => l.videoId === c.videoId).length < maxPerVideo
    && lessons.filter(l => l.topic === c.topic).length < maxPerTopic;
  // Keep explicit topics and platform guidance visible even on very short briefs.
  const platform = domain.filter(t => t === 'ios' || t === 'android');
  for (const topic of new Set([...explicit, ...platform])) {
    const hit = candidates.find(c => c.topic === topic && available(c));
    if (hit) lessons.push(hit);
  }
  for (const c of candidates) {
    if (lessons.length >= limit) break;
    if (available(c)) lessons.push(c);
  }
  return { stage, industry: resolved, brief, count: lessons.length, lessons };
}

const PRINT_MEDIUM = /\b(flyer|flyers|poster|posters|print(?:ed)?(?:\s+menu)?|menu card|brochure|leaflet|handbill|postcard|door sign|signage|packaging|wine label|product label|label design|vinyl sleeve|business card|ticket design|booklet|zine)\b/i;
const CAMPAIGN_MEDIUM = /\b(pitch deck|slide deck|investor deck|presentation deck|presentation slides|social post|social media (?:post|kit|pack|graphics?|campaign)|instagram (?:post|story|reel|carousel|ad|graphic)|tiktok (?:ad|graphic|cover|post)|(?:social|instagram|linkedin)\s+carousel|carousel (?:post|ad)|ad creative|banner ad|facebook ad|meta ad|youtube thumbnail|thumbnail|newsletter header|email header|transactional email|confirmation email|campaign graphics?)\b/i;
const MOBILE_DELIVERABLE = /\b(?:ios|iphone|ipad|android|swiftui|jetpack compose)\b(?:\s+(?!web\b|(?:safari|chrome|browser)\s+(?:dashboard|ui|screen)\b)\w+){0,2}\s+\b(?:app|application|dashboard|ui|screen|client)\b|\b(?:mobile|phone|smartphone|native|cross-platform)\s+(?:(?!web\b)\w+\s+)?app\b|\b(?:ios|android)\s+(?:booking|banking|habit|medicine|delivery|fitness|notes?|chat|clone)\b|(?<!\bweb )\bapp\s+for\s+(?:ios|android|iphone|ipad)\b/i;
const MOBILE_WEB = /\bmobile[-\s]+web\b(?!\s*app\b)/i;
const WEB_DELIVERABLE = /\b(?:mobile\s+web\s+(?:landing\s+page|site|website)|landing\s+page|marketing\s+site|website|web\s*site|web\s*page|webpage|homepage|home\s+page|\bsite\b)\b/i;
const UI_DELIVERABLE = /\b(?:web\s*app|saas\s+(?:dashboard|app|workspace|tool|crm)|dashboard|admin\s+panel|inventory\s+table|data\s+table|checkout\s+form|booking\s+form|ui\s+component|workspace|crm|erp|portal|kanban)\b/i;
const BRAND_DELIVERABLE = /\b(?:logo|wordmark|monogram|emblem|favicon|brand\s+identity|visual\s+identity|brand\s+system|brand\s+guidelines)\b/i;

// A browser device is test context unless the brief also requests native work.
function browserOnly(b, medium = '') {
  const explicit = String(medium || '').trim().toLowerCase();
  if (explicit === 'mobile') return false;
  if (['web', 'product-ui'].includes(explicit)) return true;
  const browser = /\bmobile[-\s]+(?:web|webapp|browser|safari|chrome)\b/.test(b) ||
    (/\b(?:ios|iphone|ipad|android)\b/.test(b) && (WEB.test(b) || /\b(?:safari|chrome|webapp)\b/.test(b)));
  return browser && !MOBILE_DELIVERABLE.test(b) && !NATIVE_FRAMEWORK.test(b);
}

const DIRECTORS = {
  print: { id: 'print', label: 'Print & Physical Director', file: 'directors/print.md', proofLane: 'raster', loadsCards: ['11', '12'] },
  web: { id: 'web', label: 'Web & Editorial Director', file: 'directors/web.md', proofLane: 'dom', loadsCards: ['07', '13', '14'] },
  'product-ui': { id: 'product-ui', label: 'Product UI & Systems Director', file: 'directors/product-ui.md', proofLane: 'dom', loadsCards: ['05', '06', '02'] },
  mobile: { id: 'mobile', label: 'Mobile App Director (iOS & Android)', file: 'directors/mobile.md', proofLane: 'native', loadsCards: ['03', '04', '06'] },
  brand: { id: 'brand', label: 'Brand & Identity Director', file: 'directors/brand.md', proofLane: 'raster', loadsCards: ['12', '08', '11'] },
  campaign: { id: 'campaign', label: 'Campaign, Decks & Social Director', file: 'directors/campaign.md', proofLane: 'raster', loadsCards: ['07', '11'] },
  spatial: { id: 'spatial', label: 'Spatial, 3D & Motion Director', file: 'directors/spatial.md', proofLane: 'dom', loadsCards: ['01', '02', '07'] },
};

// Only attach specialist proof to requested work. Keep surrounding surfaces in order.
const OUTPUTS = [
  ['typeface', /\.(otf|ttf|woff2?)$/i, 'brand', '11', /\b(?:custom (?:alphabet|font|(?:display )?typeface)|(?:fitted|original|custom|variable|new) (?:sans|serif|font) family|font family|typeface|installable (?:font|otf|ttf)|(?:otf|ttf) files?)\b(?! (?:size|picker|preview|menu))/g,
    'Confirm glyph coverage and source licensing. Fit sidebearings before kerning pairs. Install the export and test words, numerals and each weight.'],
  ['mascot', /\.(svg|html|json|gif|webp|mp4|webm|mov)$/i, 'spatial', '02', /\b(?:mascot|character)\b(?! (?:count|limit|counter|field))/g,
    'Separate moving parts, set pivots and stagger the idle and gesture. Inspect the loop seam frame by frame and supply a reduced-motion pose.'],
  ['line-art', /\.(html|svg|js|mjs|jsx|tsx|vue|svelte)$/i, 'spatial', '02', /\b(?:line[ -]?(?:art|drawing|work|illustration)|3d wireframe|isometric (?:illustration|drawing)|hidden[ -]line)\b/g,
    'Build projected geometry with hidden edges removed. Check rotation, zoom and reset with keyboard and touch, plus a static fallback.'],
  ['dimensions', /\.(fig|sketch|svg|pen|html|xd)$/i, 'product-ui', '05', /\b(?:dimensioned|measured ui|exact dimensions|measurements and annotations|redlines?|annotated (?:spec|handoff)|dimension annotations|spacing specs?)\b/g,
    'Supply editable layers, constraints, measurements, units and states. Resize the component and compare the built spacing with the annotated source.'],
  ['device-photo', /\.(jpe?g|png|webp|avif|heic|tiff?)$/i, 'campaign', '13', /\b(?:device|phone|iphone|tablet|laptop|in-hand) (?:product )?(?:photo(?:graph|graphy)?|shot)\b|\b(?:photograph|shoot|capture (?:a |an )?(?:photo|shot|image)|editorial (?:campaign )?image)\b.{0,60}\b(?:device|phone|iphone|tablet|laptop)\b/g,
    'Capture the working UI on the real device. Check screen legibility, grip, glare and perspective at delivery size. Label any composite or render.'],
  ['launch-film', /\.(mp4|webm|mov|m4v)$/i, 'campaign', '02', /\b(?:launch|promo|product|release|teaser|announcement) (?:film|video|movie|reel|trailer)\b/g,
    'Storyboard the opening, working demo and end frame. Play the final export through and check duration, cuts, captions and the final hold.'],
];

function requestedOutputs(brief) {
  const b = normalize(brief);
  const results = [];
  for (const [id, formats, medium, card, pattern, check] of OUTPUTS) {
    for (const match of b.matchAll(pattern)) {
      const before = b.slice(0, match.index).split(/[.;!?]|\b(?:and(?!\s+(?:its|their|the same)\b)|then|but|plus)\b/).pop();
      const after = b.slice(match.index + match[0].length);
      if (/\b(?:without|no|not|avoid|skip|already|embed|reuse|previewing|choose|select|use|ignore|using|show|watch|play|links? to|copy for|storyboard for|script for|poster for|pick|compare)\b/.test(before) ||
          /^s? (?:studio|company|agency|thumbnail|poster|script|storyboard|player|picker|gallery|library|editor|generator|maker|service|template|examples?)\b/.test(after)) continue;
      if (/\b(?:website|app|page|logo|form|dashboard|site|player) (?:for|about|showing|with|featuring)\b/.test(before)) continue;
      if (/\b(?:current|existing|supplied|provided)\b/.test(before) &&
          !(id === 'mascot' && /\banimate\b/.test(before))) continue;
      if (/^(typeface|font family)$/.test(match[0]) && !/\b(?:new|custom|fitted|original|glyphs?|kerning|installable|otf|ttf|draw)\b/.test(b)) continue;
      if (id === 'typeface' && !/\b(?:draw|design|make|create|build|develop|export|installable|kern|glyphs?)\b/.test(b)) continue;
      if (id === 'mascot' && /\bstatic\b/.test(before)) continue;
      if (id === 'mascot' && !/\b(?:animat\w+|loops?|looping|motion|blink\w*|waves?|idle)\b/.test(before + ' ' + after.split(/[.;!?]/)[0])) continue;
      if (id === 'line-art' && !/\b(?:interactive|3d|rotate|rotation|zoom|drag|draggable|orbit)\b/.test(b)) continue;
      if (id === 'dimensions' && !/\b(?:handoff|hand-off|specs?|layers?|component|annotat\w*|redlines?|developers?|figma|dashboard|ui)\b/.test(b)) continue;
      results.push({ id, formats, medium, card, check, index: match.index });
      break;
    }
  }
  return results.sort((a, b) => a.index - b.index);
}

function inferMedium(brief, { industry = '', medium = '', outputs = requestedOutputs(brief) } = {}) {
  const explicit = String(medium || '').trim().toLowerCase();
  if (explicit && Object.prototype.hasOwnProperty.call(DIRECTORS, explicit)) return explicit;
  const b = surfaceText(brief);
  const resolvedIndustry = industry || inferIndustry(brief);
  const clean = text => text
    .replace(/\bprint[\s-]+on[\s-]+demand\b/gi, 'subject')
    .replace(/\bbrochure[\s-]+(?:website|web\s*site|site)\b/gi, 'website')
    .replace(/\b(?:flyer|poster|menu|logo|deck|label|brochure|packaging|print|signage)[\s-]+(?:maker|builder|generator|creator|editor|shop|store|company|studio|agency|orders?|prints?|printing)\b/gi, 'subject')
    .replace(/\b(?:instagram|tiktok|facebook|twitter|linkedin)[\s-]+clone\b/gi, 'subject')
    .replace(/\btable[\s-]+settings\b/gi, 'subject')
    .replace(/\b(?:slides?|carousel)[\s-]+(?:component|widget|block)\b/gi, 'ui component');

  const cleaned = clean(b);
  const candidates = [
    ['spatial', SPATIAL],
    ['mobile', MOBILE_DELIVERABLE],
    ['mobile', NATIVE_FRAMEWORK],
    ['print', PRINT_MEDIUM],
    ['campaign', CAMPAIGN_MEDIUM],
    ['brand', makesLogo(cleaned) || /\b(?:brand\s+identity|visual\s+identity|brand\s+system|brand\s+guidelines)\b/i.test(cleaned) ? BRAND_DELIVERABLE : null],
    ['product-ui', UI_DELIVERABLE],
    ['web', WEB_DELIVERABLE],
    ['web', MOBILE_WEB],
  ];
  const first = outputs[0];
  let best = first && { id: first.medium, index: clean(b.slice(0, first.index)).length, priority: -1 };
  for (let priority = 0; priority < candidates.length; priority++) {
    const [id, re] = candidates[priority];
    if (!re) continue;
    const match = re.exec(cleaned);
    if (!match) continue;
    if (!best || match.index < best.index || (match.index === best.index && priority < best.priority)) {
      best = { id, index: match.index, priority };
    }
  }
  if (best) return best.id;

  if (SPATIAL.test(b) || resolvedIndustry === '3d-web') return 'spatial';
  if (browserOnly(b)) return 'web';
  if (IOS.test(b) || ANDROID.test(b) || (MOBILE.test(b) && !WEB.test(b)) || ['mobile', 'mobile-ios', 'mobile-android'].includes(resolvedIndustry)) return 'mobile';
  if (makesLogo(b) || resolvedIndustry === 'brand') return 'brand';
  if (classifyBrief(brief, resolvedIndustry).mode === 'operate' || (resolvedIndustry === 'saas' && !/\b(landing page|marketing site)\b/i.test(b))) return 'product-ui';
  return 'web';
}

function routeDirector(brief, { industry = '', medium = '', outputs: matches = requestedOutputs(brief) } = {}) {
  const resolvedIndustry = industry || inferIndustry(brief, medium);
  const id = inferMedium(brief, { industry: resolvedIndustry, medium, outputs: matches });
  const outputs = matches.map(({ id, check }) => ({ id, check }));
  const { scope } = classifyBrief(brief, resolvedIndustry);
  const overlayRequired = scope === 'heavy' || (scope === 'light' && !isKnownIndustry(resolvedIndustry));
  return { ...DIRECTORS[id], industry: resolvedIndustry, overlayRequired, ...(outputs.length && { outputs }) };
}

module.exports = {
  inferIndustry,
  domainsFor,
  makesLogo,
  newBusiness,
  needsBrandProof,
  assessBriefClarity,
  classifyBrief,
  requestedOutputs,
  routeCardIds,
  rankLessons,
  DIRECTORS,
  inferMedium,
  routeDirector,
};
