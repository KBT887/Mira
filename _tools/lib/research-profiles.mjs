/**
 * Safeguard 2: Domain-Adaptive Research Matrix + Unfamiliar Industry Protocol.
 * Defines concrete, verifiable primary-source research profiles per industry.
 * Unfamiliar or unrecognized domains are NEVER silently coerced into `saas`.
 */

const PLACE_PROFILE = {
  checkObject: 'placeCheck',
  summary: 'Verify the physical venue, street approach, current tenant, real interior, menu/prices/hours, and guest friction before drawing.',
  checklist: [
    'Location and neighbourhood context verified on Google Maps',
    'Satellite imagery checked (parking, transit, surroundings, approach)',
    'Street View capture date checked and current tenant confirmed (reject stale pre-renovation views)',
    'Real exterior entrance and signage observed (or photo gap honestly disclosed)',
    'Real interior atmosphere, lighting, and seating observed (no stock/AI stand-ins)',
    'Actual menu/offerings, prices, and hours cross-checked against primary owner sources',
    'Real customer complaints gathered from recent reviews',
    'Booking, reservation, or walk-in flow friction traced end to end',
  ],
  requiredFields: [
    'mapsChecked',
    'satelliteChecked',
    'streetViewDate',
    'currentTenantConfirmed',
    'entranceObserved',
    'interiorObserved',
    'offeringsAndHoursVerified',
  ],
};

const SOFTWARE_TOOL_PROFILE = {
  checkObject: 'toolCheck',
  summary: 'Study real user complaints, speed up the primary workflow, and design explicit interruption/offline/relaunch recovery with zero unverified automation claims.',
  checklist: [
    'Real user complaints gathered from App Store, Play Store, or practitioner forums',
    'Primary workflow speed measured (minimum steps to complete the core job)',
    'Interruption, offline, timeout, and app-relaunch recovery explicitly designed',
    'Zero unverified automation, silent sync, or background-action claims',
  ],
  requiredFields: ['realComplaints', 'interruptionRecoveryPlan'],
};

export const RESEARCH_PROFILES = {
  hospitality: {
    id: 'hospitality',
    label: 'Hospitality & Venues',
    ...PLACE_PROFILE,
  },
  place: {
    id: 'place',
    label: 'Physical Place & Local Venue',
    ...PLACE_PROFILE,
  },
  retail: {
    id: 'retail',
    label: 'Physical Retail & Storefront',
    ...PLACE_PROFILE,
  },
  finance: {
    id: 'finance',
    label: 'Finance, Banking & Payments',
    checkObject: 'domainCheck',
    summary: 'Verify real money journeys, honest trust cues, transaction failure/recovery states, security/compliance norms, and unambiguous numerical accessibility.',
    checklist: [
      'Core user journeys traced (balance check, transfer/payment, dispute, statement/reconcile)',
      'Trust cues verified against real entity/regulatory status (fee clarity, zero fake social proof)',
      'Transaction pending, failed, partial, timeout, and recovery states designed',
      'Security and compliance expectations mapped (auth, session limits, privacy, confirmation receipts)',
      'Accessibility and clear numbers verified (tabular numerals, unambiguous currency/signs, WCAG AA contrast)',
    ],
    requiredFields: [
      'userJourneys',
      'trustCues',
      'transactionErrorRecovery',
      'securityCompliance',
      'accessibilityAndClearNumbers',
    ],
  },
  apparel: {
    id: 'apparel',
    label: 'Apparel, Fashion & Streetwear',
    checkObject: 'domainCheck',
    summary: 'Ground direction in real wearers, cultural lineage, garment materials/fit, honest positioning, authentic editorial photography, and direct rivals.',
    checklist: [
      'Target audience, wear occasions, and community expectations researched',
      'Cultural influences and authentic visual references documented (no generic fashion templates)',
      'Fabrics, materials, construction, care, and sizing/fit details verified',
      'Brand positioning and price-tier honesty defined',
      'Real editorial and garment photography plan set (texture, drape, fit on real bodies)',
      'Direct competitors benchmarked on lookbook craft, product clarity, and sizing confidence',
    ],
    requiredFields: [
      'targetAudience',
      'culturalInfluences',
      'materialsAndSizing',
      'brandPositioning',
      'editorialPhotography',
      'directCompetitors',
    ],
  },
  editorial: {
    id: 'editorial',
    label: 'Editorial, Science, Field Guides & Docs',
    checkObject: 'domainCheck',
    summary: 'Verify primary factual/scientific accuracy, real reading/observation conditions, educational clarity, plain-language jargon help, and verifiable citations.',
    checklist: [
      'Primary scientific, historical, or factual data verified against authoritative sources',
      'Real observation or reading conditions considered (phone glare, night/dark adaptation, scannability)',
      'Educational clarity and progressive disclosure structured for non-experts',
      'Domain jargon explained inline with clear units and plain-language equivalents',
      'Source citations, observation dates, and scope/uncertainty notes included',
    ],
    requiredFields: [
      'factualAccuracy',
      'readingConditions',
      'educationalClarity',
      'jargonExplanation',
      'sourceCitations',
    ],
  },
  brand: {
    id: 'brand',
    label: 'Brand Identity & Logo Systems',
    checkObject: 'domainCheck',
    summary: 'Anchor the mark in real brand meaning, category differentiation, restrained symbolism, monochrome 16px/32px & physical scalability, and lookalike clearance.',
    checklist: [
      'Brand meaning, positioning, and promise articulated in plain words',
      'Category differentiation mapped against real direct competitors',
      'Symbolism and conceptual restraint tested (no decorative clutter)',
      'Monochrome 16px/32px legibility and physical reproduction/scalability planned (print, sign, stitch, favicon)',
      'Lookalike, trademark, handle, and live domain availability clearance checked',
    ],
    requiredFields: [
      'brandMeaning',
      'categoryDifferentiation',
      'symbolism',
      'monochromeAndPhysicalScalability',
      'lookalikeClearance',
    ],
  },
  trade: {
    id: 'trade',
    label: 'Local Trades & Field Services',
    checkObject: 'toolCheck',
    summary: 'Verify service area, emergency urgency flow, licensing/credibility proof, real customer concerns, booking/call friction, and offline/field recovery.',
    checklist: [
      'Real service area and response-time expectations verified',
      'Emergency and urgent call/quote flow prioritized with zero friction',
      'Credibility and licensing proof gathered (licenses, insurance, real job photos, honest reviews)',
      'Real customer concerns and trade complaints researched',
      'Booking, call, and estimate friction minimized for one-handed mobile use',
      'Offline, weak-signal, and mid-job interruption recovery planned',
    ],
    requiredFields: ['realComplaints', 'interruptionRecoveryPlan'],
  },
  ecommerce: {
    id: 'ecommerce',
    label: 'E-Commerce & Online Stores',
    checkObject: 'domainCheck',
    summary: 'Verify product specs, real buyer complaints, checkout and error recovery friction, and transparent shipping/returns/pricing.',
    checklist: [
      'Product specs, pricing, shipping, and return policies verified transparently',
      'Real buyer complaints and return reasons studied from reviews',
      'Cart, checkout, and payment error/recovery friction traced',
      'Honest trust cues verified without fake urgency or dark patterns',
    ],
    requiredFields: ['productClarity', 'realComplaints', 'checkoutFriction', 'trustAndReturns'],
  },
  saas: {
    id: 'saas',
    label: 'SaaS & Web Software Tools',
    ...SOFTWARE_TOOL_PROFILE,
  },
  mobile: {
    id: 'mobile',
    label: 'Cross-Platform Mobile App',
    ...SOFTWARE_TOOL_PROFILE,
    checklist: [
      ...SOFTWARE_TOOL_PROFILE.checklist,
      'Native iOS (HIG/Dynamic Type) and Android (Material 3/edge-to-edge) conventions respected',
    ],
  },
  'mobile-ios': {
    id: 'mobile-ios',
    label: 'iOS Native App',
    ...SOFTWARE_TOOL_PROFILE,
    checklist: [
      ...SOFTWARE_TOOL_PROFILE.checklist,
      'Apple HIG navigation, Dynamic Type scaling, safe areas, and haptics respected',
    ],
  },
  'mobile-android': {
    id: 'mobile-android',
    label: 'Android Native App',
    ...SOFTWARE_TOOL_PROFILE,
    checklist: [
      ...SOFTWARE_TOOL_PROFILE.checklist,
      'Material 3 components, edge-to-edge insets, predictive back, and TalkBack focus respected',
    ],
  },
  '3d-web': {
    id: '3d-web',
    label: '3D / WebGL Interactive Web',
    ...SOFTWARE_TOOL_PROFILE,
    checklist: [
      ...SOFTWARE_TOOL_PROFILE.checklist,
      'Frame budget, WebGL fallback, prefers-reduced-motion, and keyboard navigation verified',
    ],
  },
  unfamiliar: {
    id: 'unfamiliar',
    label: 'Unfamiliar / Specialized Domain (Protocol Required)',
    checkObject: 'unfamiliarResearch',
    summary: 'Do NOT force an unfamiliar or ambiguous domain into a SaaS template. Study primary domain sources, learn native conventions, and list alien traps avoided.',
    checklist: [
      'Write a concrete domainBrief explaining who uses this, in what physical/operational context, and what errors cost',
      'Consult at least 2 primary domain sources (standards, field manuals, practitioner forums, real niche tools)',
      'Record concrete conventionsLearned (units, terminology, visual encodings, workflow habits)',
      'Record concrete trapsAvoided (generic SaaS/marketing patterns that would break practitioner trust)',
    ],
    requiredFields: [
      'domainBrief',
      'primarySourcesChecked',
      'conventionsLearned',
      'trapsAvoided',
    ],
  },
};

export function isKnownIndustry(industry) {
  const key = String(industry || '').trim().toLowerCase();
  return Boolean(key && key !== 'unfamiliar' && Object.prototype.hasOwnProperty.call(RESEARCH_PROFILES, key));
}

export const DOMAIN_CHECK_INDUSTRIES = new Set(['finance', 'apparel', 'editorial', 'brand', 'ecommerce']);

export function getResearchProfile(industry) {
  const key = String(industry || '').trim().toLowerCase();
  if (isKnownIndustry(key)) return RESEARCH_PROFILES[key];
  return RESEARCH_PROFILES.unfamiliar;
}

export function getRequiredResearchFields(industry) {
  return [...getResearchProfile(industry).requiredFields];
}
