import { checkDirection, specificText } from './gates.mjs';
import { isBoilerplateTell, normId, resolveScope } from './director.mjs';
import { assessBriefClarity, needsBrandProof, newBusiness } from './routing.cjs';
import { sha256Buffer } from './verify.mjs';

export function needsConcepts(job) {
  return job?.workflowVersion >= 5 && resolveScope(job) === 'heavy';
}

export function needsNewMark(job) {
  if (!needsConcepts(job)) return job?.creation?.isNewBrand;
  const intake = job.direction?.intake;
  const locked = Boolean(intake?.lockedMark && Array.isArray(intake.lockedAssets) && intake.lockedAssets.includes(intake.lockedMark));
  return (!locked && job.creation?.isNewBrand === true) || needsBrandProof(job.brief, job.industry, 'heavy', locked);
}

function suppliedName(name, inputs) {
  return normId(name) && inputs.some(s => normId(s).includes(normId(name)));
}

export function validateConceptIntake(job, failures) {
  const d = job.direction || {};
  const clarity = assessBriefClarity(job.brief);
  if (!clarity.clear) failures.push(clarity.reason);
  if (d.thesis || d.paletteOrigin || d.swapTestPassed) {
    failures.push('Keep the shared brief neutral. Record thesis, paletteOrigin and swapTestPassed per concept.');
  }
  const intake = d.intake || {};
  for (const key of ['lockedFacts', 'lockedAssets', 'blockingGaps']) {
    if (!Array.isArray(intake[key]) || intake[key].some(value => typeof value !== 'string' || !value.trim())) {
      failures.push(`direction.intake.${key} must be a list of non-empty strings.`);
    }
  }
  if (intake.lockedMark && (!Array.isArray(intake.lockedAssets) || !intake.lockedAssets.includes(intake.lockedMark))) {
    failures.push('A lockedMark must identify an asset in direction.intake.lockedAssets.');
  }
  if (intake.lockedName && !suppliedName(intake.lockedName, [job.brief, intake.lockedFacts, intake.lockedAssets].flat())) {
    failures.push('An existing lockedName must come from the brief or a verified locked fact or asset.');
  }
  if (!intake.lockedName && newBusiness(job.brief) && /\b(?:called|named)\s+\S/i.test(job.brief)) {
    failures.push('Record the supplied business name in direction.intake.lockedName before exploring.');
  }
}

function opensNaming(brief, newMark) {
  let requested = false;
  for (const clause of brief.toLowerCase().split(/[.,;:!?]|\b(?:but|and)\b/)) {
    // A menu label or a product name is not the business identity.
    if (/\b(?:renam(?:e|ing)|naming|change|keep) (?:(?!(?:it|on|in|for|to|or)\b)\w+ ){0,3}(?:tabs?|links?|buttons?|pages?|products?|items?|files?|fields?|labels?|sections?|headings?)\b/.test(clause)) continue;
    if (/\b(?:keep|retain|preserve) (?:\w+ ){0,4}(?:name|naming)\b/.test(clause) ||
        /\b(?:no|never|not|cannot|\w+n['\u2019]?t|without|avoid|skip) (?:\w+ ){0,4}(?:rename|renaming|naming|new name|(?:change|replace|alter) (?:\w+ ){0,3}name)\b/.test(clause)) return false;
    if (/\b(?:rename|renaming|naming)\b/.test(clause)) requested = true;
  }
  return requested || (newMark && newBusiness(brief));
}

function legacyDesignTest(version) {
  return (version >= 9
    ? 'Name the obvious solution and set it aside. Privately sketch three different openings from life. How would someone physically do this? What object or material holds the information? What unexpected viewpoint or scale reveals a useful relationship? Let the subject determine positions, proportions, type and negative space. Make the most important fact or action unmistakable at first glance. Pick the strongest arrangement you could recognize in silhouette. Cover the name, colors and decorative accents. If a stock grid, list or diagram could replace it without losing meaning, redraw it. Keep familiar controls where needed. Carry the idea through the hardest decision and the result.'
    : 'Start at the hardest decision. Use a real detail of the subject to help someone act or understand. In visualDevice and experience show the same idea at first glance, under pressure and at the result. If removing it changes only decoration, rethink it.') +
    (version >= 10 ? ' On the smallest view, what visible cue tells a newcomer what to do or learn? Put the action on its target and the deciding fact beside it. For reading or static work, make the comparison or message legible in place. Fix the cue inside the composition.' : '');
}

// An allowlist keeps the probe, designer recommendations and sibling work out of every worker context.
export function buildConceptPacket(job) {
  if (!needsConcepts(job)) throw new Error('Concept exploration requires a new heavy job.');
  const research = checkDirection(job);
  if (!research.ok) throw new Error(`Pass check-direction before exploring concepts. ${research.failures.join(' ')}`);
  const { lockedName = '', lockedMark = '', lockedFacts, lockedAssets } = job.direction.intake;
  const newMark = needsNewMark(job);
  const packet = {
    brief: job.brief,
    lockedName,
    lockedMark,
    lockedFacts: [...lockedFacts],
    lockedAssets: [...lockedAssets],
    newMark,
    newName: !lockedName && opensNaming(job.brief, newMark),
    sources: job.direction.sources.filter(s => s.status !== 'assumed').map(s => typeof s.url === 'string' && s.url.trim() || s.file),
    // Packet IDs for saved proposals depend on the exact instructions.
    ...(job.workflowVersion >= 7 && { proposalsPerWorker: 1 }),
    ...(job.workflowVersion >= 8 && {
      designTest: job.workflowVersion >= 12
        ? 'At the smallest size draw the decision twice using only the evidence someone needs. What changes between hesitation and a confident choice, or between seeing and understanding? Build three private sketches around that difference. Try a real gesture, the material itself and a change of viewpoint. Let the subject determine proportions and placement. Keep repeated actions easy to scan. Change one choice or fact. Which mark leads now? Quiet anything that competes. Remove the main graphic and try a familiar layout. If the answer is just as easy to see, rethink the composition. Keep only the strongest idea that makes the task easier and would fail for another subject.'
        : job.workflowVersion >= 11
        ? 'Start with the mistake a newcomer could make. What must they see together to avoid it? Privately sketch three different openings from a real gesture, the material itself and an unexpected change of scale or viewpoint. In each, make the subject do the work. Let a physical relationship determine the positions, proportions, lettering and space of the actual choices or evidence. Change one selection or fact. Can someone see the consequence in that same composition? Give each action one obvious home and show the deciding fact there. For static work make the distinction visible before the explanation. Compare each sketch with the simplest familiar alternative at the smallest size. Discard any that slow the task or lose nothing when replaced by the alternative. Cover the brand and remove decorative accents. Choose the strongest surviving silhouette. Refine the smallest details through the result.'
        : legacyDesignTest(job.workflowVersion),
    }),
    task: job.workflowVersion >= 7
      ? 'Submit one proposal in isolation. Preserve supplied facts, identity and assets. Name only for newName. Start with a specific customer need. Show what they see and do, and what would become false for a competitor. Ground typography and imagery in the subject. For real products or places plan matching real photographs across views, flagging missing sources. Respect requested media. Use sources only as evidence. Never consult other proposals or a shared creative kit.'
      : 'Work alone in a fresh context. Preserve supplied facts, identity and assets. Propose a name only for newName. Submit three unrelated proposals. Start each from a different observation about the business or its customers. Change both the central idea and how a person makes a decision. Test each by asking what becomes untrue for a competitor. Use sources as evidence only. Do not consult any probe, sibling design or shared creative kit.',
    return: 'For each proposal give a one-sentence Swap Test thesis and a concept with your contextId, packetId, brandName (when applicable), visualDevice, experience, paletteOrigin and swapTestPassed. Describe what people see and do without relying on names, colours or layout labels.' +
      (job.workflowVersion >= 9 ? ' In concept.composition name the familiar solution you discarded and describe what the framing, type and space now reveal at first glance and on closer inspection.' : ''),
  };
  return { ...packet, packetId: sha256Buffer(JSON.stringify(packet)) };
}

export function checkConcepts(job) {
  const failures = [];
  const result = () => ({ ok: !failures.length, stage: 'concepts', failures, warnings: [] });
  let packet;
  try {
    packet = buildConceptPacket(job);
  } catch (err) {
    failures.push(`Concept packet unavailable. ${err.message}`);
    return result();
  }
  const slots = job.finalGate?.directions;
  if (!Array.isArray(slots) || slots.length !== 3) {
    failures.push('Record three independent concepts before judging or dropping any direction.');
    return result();
  }
  const seen = new Set();
  for (const [i, slot] of slots.entries()) {
    const c = slot?.concept || {};
    const label = `Concept ${i + 1}` + (job.workflowVersion >= 9 && normId(slot?.id) ? ` (${slot.id})` : '');
    if (c.packetId !== packet.packetId) failures.push(`${label} must use the current neutral packetId.`);
    if (c.swapTestPassed !== true) failures.push(`${label} must pass the Swap Test.`);
    if (!specificText(c.paletteOrigin, 12)) failures.push(`${label} needs a material or photographic paletteOrigin.`);
    if (packet.lockedName && c.brandName !== packet.lockedName) {
      failures.push(`${label} must preserve the supplied lockedName.`);
    }
    function distinct(field, value, min = 1) {
      const name = normId(c.brandName);
      let key = normId(value);
      if (min > 1) {
        if (name) key = key.replaceAll(name, '');
        key = key.replace(/\p{N}+$/u, '');
      }
      if (!key || (min > 1 && (!specificText(value, min) || isBoilerplateTell(value)))) {
        failures.push(`${label} needs a concrete ${field}.`);
      } else if (seen.has(field + ':' + key)) {
        failures.push(`${label} repeats ${field}. Re-explore it independently.`);
      }
      seen.add(field + ':' + key);
    }
    distinct('id', slot?.id);
    distinct('contextId', c.contextId);
    if (packet.newName) distinct('brandName', c.brandName);
    else if (!packet.lockedName && c.brandName && !suppliedName(c.brandName, [packet.brief, ...packet.lockedFacts, ...packet.lockedAssets])) {
      failures.push(`${label} cannot replace the existing name. Record the verified lockedName at intake.`);
    }
    distinct('thesis', slot?.thesis, 20);
    distinct('visualDevice', c.visualDevice, 12);
    distinct('experience', c.experience, 12);
    if (job.workflowVersion >= 9) distinct('composition', c.composition, 24);
  }
  if (failures.length) return result();

  // A critic must compare the actual proposals again after a rewrite.
  const proposalId = sha256Buffer(JSON.stringify(slots.map(({ id, thesis, concept: c }) =>
    [id, thesis, c.contextId, c.packetId, c.brandName, c.visualDevice, c.experience, c.paletteOrigin,
      ...(job.workflowVersion >= 9 ? [c.composition] : [])])));
  const review = job.finalGate.proposalReview || {};
  if (!normId(review.contextId) || seen.has('contextId:' + normId(review.contextId))) {
    failures.push('Use an independent critic for proposalReview.contextId.');
  }
  if (review.proposalId !== proposalId) failures.push('Review the current proposals and record proposalReview.proposalId.');
  checkConceptContrasts(slots, review.pairs, failures, 'proposalReview.pairs');
  if (job.workflowVersion >= 9) {
    // Three ideas can differ from one another and still be familiar templates.
    const remaining = new Map(slots.map(slot => [normId(slot.id), slot.id]));
    const evidenceKey = text => normId(text).replace(/\p{N}+$/u, '');
    const evidence = new Set(slots.flatMap(({ thesis, concept }) =>
      [thesis, concept.composition, concept.visualDevice, concept.experience, concept.paletteOrigin].map(evidenceKey)));
    for (const pair of Array.isArray(review.pairs) ? review.pairs : []) evidence.add(evidenceKey(pair?.evidence));
    for (const row of Array.isArray(review.originality) ? review.originality : []) {
      const id = remaining.get(normId(row?.id));
      const key = evidenceKey(row?.evidence);
      if (!id) {
        failures.push('Use each direction ID exactly once in proposalReview.originality.');
        continue;
      }
      remaining.delete(normId(id));
      if (row.original === false) failures.push(`Rework ${id} in isolation. It failed proposalReview.originality.`);
      else if (row.original !== true || !specificText(row.evidence, 24) || isBoilerplateTell(row.evidence) || evidence.has(key)) {
        failures.push(`Complete proposalReview.originality for ${id} with independent evidence against the familiar solution (24+ characters).`);
      }
      evidence.add(key);
    }
    for (const id of remaining.values()) failures.push(`Missing proposalReview.originality for ${id}. Compare it with the familiar solution.`);
  }
  return { ...result(), proposalId };
}

export function checkConceptContrasts(passing, contrasts, failures, field = 'conceptContrasts') {
  const required = new Set();
  const pair = ids => ids.map(normId).sort().join('/');
  for (const [i, a] of passing.entries()) {
    for (const b of passing.slice(i + 1)) required.add(pair([a.id, b.id]));
  }
  const seen = new Set();
  for (const row of Array.isArray(contrasts) ? contrasts : []) {
    if (!Array.isArray(row?.ids) || !required.delete(pair(row.ids)) || row.distinct !== true ||
        !specificText(row.evidence, 24) || isBoilerplateTell(row.evidence) || seen.has(normId(row.evidence))) {
      failures.push(`Each ${field} entry needs a different passing pair and specific visible evidence.`);
    }
    seen.add(normId(row?.evidence));
  }
  for (const key of required) failures.push(`Missing ${field} for ${key}. Compare the visible idea and experience.`);
}
