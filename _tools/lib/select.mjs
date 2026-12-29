import { loadAllEvidence } from './evidence.mjs';
import { rankLessons } from './routing.cjs';

export { inferIndustry } from './routing.cjs';

export function selectLessons({ evidenceDir, ...options } = {}) {
  return rankLessons(loadAllEvidence(evidenceDir).videos, options);
}
