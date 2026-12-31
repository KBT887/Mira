import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './evidence.mjs';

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

export function agentNext(result) {
  const { state, owner, command, scope, proofLane, blockers } = result;
  const tweak = scope === 'tweak';
  const read = {
    BLOCKED_INTAKE: 'guide direction 1',
    DIRECTION_RESEARCH: tweak ? 'guide direction 1 2' : 'guide direction 3 4 5',
    DIAGNOSTIC_PROBE: 'guide craft 2',
    DIRECTOR_TALLY: 'guide review 2',
    ANCHOR_BREAK_AND_CREATE: 'guide craft 2 3',
    FINAL_GATE: 'guide review 2b',
    AWAIT_USER_SELECTION: 'guide review 2b',
    WINNER_POLISH: 'guide craft 5',
    APPLY_REPAIR: 'guide craft 6 7',
    INDEPENDENT_REVIEW: 'guide review 3 4 5 6 7',
    READY_TO_PRESENT: 'guide review 8',
  }[state];
  const focused = tweak && state === 'DIRECTION_RESEARCH';
  const shown = owner === 'human' ? blockers : blockers.slice(0, 3);
  return {
    state, owner, command, scope, proofLane, read,
    action: focused ? 'Describe the problem and exact defect. Justify one relevant lesson.' : result.action,
    requiredInputs: focused ? ['direction.peopleProblem', 'direction.defectScope', 'direction.appliedLessons'] : result.requiredInputs,
    blockerCount: blockers.length, blockers: shown,
    ...(shown.length < blockers.length && { details: 'Run next without --agent for all blockers.' }),
  };
}
