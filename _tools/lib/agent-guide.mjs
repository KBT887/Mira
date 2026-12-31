import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './evidence.mjs';
import { COLD_READ_REQUIRED } from './gates.mjs';
import { assessBriefClarity } from './routing.cjs';

const guides = new Map([
  ['direction', '02_direction/method.md'],
  ['craft', '03_create/craft.md'],
  ['review', '04_review/review.md'],
]);

// Use the same numbered source sections as the human playbook.
export function readGuide(name, sections) {
  if (!guides.has(name) || !sections.length) throw new Error('Usage: guide <direction|craft|review> <section> ...');
  const doc = fs.readFileSync(path.join(REPO_ROOT, guides.get(name)), 'utf8');
  const blocks = new Map();
  for (const block of doc.split(/(?=^## \d+[a-z]?\. )/m)) {
    const id = block.match(/^## (\d+[a-z]?)\. /)?.[1];
    if (id) blocks.set(id, block.trimEnd());
  }
  return [...new Set(sections)].map(id => {
    if (!blocks.has(id)) throw new Error('Unknown ' + name + ' section: ' + id);
    return blocks.get(id);
  }).join('\n\n');
}

// Keep a representative error from each repeated form row before taking
// the first three examples. The gate's own text and total stay authoritative.
function examples(blockers) {
  if (blockers.length <= 3) return blockers;
  const rows = new Map();
  for (const line of blockers) {
    const key = line.match(/\b(?:direction|creation|review|finalGate)\.\w+|\b\w+(?=\[\d+\])/)?.[0] ?? line;
    if (!rows.has(key)) rows.set(key, line);
    if (rows.size === 3) break;
  }
  const shown = new Set(rows.values());
  for (const line of blockers) {
    if (shown.size === 3) break;
    shown.add(line);
  }
  return [...shown];
}

export function agentNext(result, job = {}) {
  const { state, owner, scope, proofLane, blockers } = result;
  let { command, action, requiredInputs } = result;
  const tweak = scope === 'tweak';
  const light = scope === 'light';
  const mark = job.creation?.isNewBrand === true;
  const blind = state === 'INDEPENDENT_REVIEW' && blockers.includes(COLD_READ_REQUIRED);
  const isolated = owner.startsWith('independent-') || state === 'INDEPENDENT_CONCEPTS' ||
    (state === 'ANCHOR_BREAK_AND_CREATE' && command.includes('check-divergence'));
  const read = {
    BLOCKED_INTAKE: 'guide direction 1',
    DIRECTION_RESEARCH: tweak ? 'guide direction 1 2' : light ? 'guide direction 1 2 3 5' : 'guide direction 1 2 3 4 5',
    INDEPENDENT_CONCEPTS: 'guide direction 6',
    DIAGNOSTIC_PROBE: 'guide craft 2 6',
    DIRECTOR_TALLY: 'guide review 2',
    ANCHOR_BREAK_AND_CREATE: command.includes('check-creation') ? 'guide craft 1 3 4 6 7'
      : mark ? 'guide craft 1 2 3 6' : 'guide craft 2 3 6',
    FINAL_GATE: 'guide review 2b',
    AWAIT_USER_SELECTION: 'guide review 2b',
    WINNER_POLISH: 'guide craft 5',
    APPLY_REPAIR: tweak ? 'guide craft 6 7' : 'guide craft 3 4 6 7',
    INDEPENDENT_REVIEW: blind ? 'guide review 3' : 'guide review 1 4 5 6 7',
    READY_TO_PRESENT: 'guide review 8',
  }[state];
  if (state === 'BLOCKED_INTAKE') {
    // A vague starter has no lessons and its inferred scope may be wrong.
    // Gaps in an otherwise clear job should never discard its existing work.
    if (assessBriefClarity(job.brief).clear) {
      command = 'node _tools/mira.mjs next <private-job.json> --agent';
    } else {
      command = 'node _tools/mira.mjs init-job "<clarified prompt>" --out <new-private-job.json> --agent';
      action = 'Clarify the request with the owner first. Carry all supplied facts, assets and open gaps into the new job.';
    }
  } else if (state === 'DIRECTION_RESEARCH' && tweak) {
    action = 'Describe the problem and exact defect. Justify one relevant lesson.';
    requiredInputs = ['direction.peopleProblem', 'direction.defectScope', 'direction.appliedLessons'];
  } else if (state === 'DIRECTION_RESEARCH' && light) {
    action = 'Verify primary sources, audit the existing system or benchmark two competitors, and justify two lessons.';
    requiredInputs = ['direction.understanding', 'direction.sources', 'direction.existingSystemAudit or direction.competitors', 'direction.appliedLessons'];
    if (job.industry === 'unfamiliar') requiredInputs.push('director.overlay');
  } else if (blind) {
    command = 'node _tools/mira.mjs review-proof <private-job.json>';
    action = 'Show only 390-first.png to a fresh reviewer. Record the cold read and save review.proof before sharing diagnostics.';
    requiredInputs = ['review.reviewer', 'review.independentContext', 'review.cold390FirstChecked', 'review.firstThingSeen', 'review.purposeUnderstood', 'review.nextActionObvious'];
  }
  const shown = blind ? [COLD_READ_REQUIRED] : owner === 'human' ? blockers : examples(blockers);
  return {
    state, owner, scope, proofLane, read, command, action, requiredInputs,
    ...(isolated && { handoff: result.hostHint.multiAgent }),
    blockerCount: blockers.length, blockers: shown,
    ...(!blind && shown.length < blockers.length && { details: 'Run next without --agent for all blockers.' }),
  };
}
