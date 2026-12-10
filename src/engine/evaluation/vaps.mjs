// SPDX-License-Identifier: AGPL-3.0-only
// Rule-level four-state semantics. Callers supply compatible reading alternatives,
// not independent unions of POS labels. This is not a sentence parser.
export function evaluateVapsRule({id, alternatives, exhaustive, gapCanRepair = false, evidence = []}) {
  if (typeof id !== 'string' || !id || !Array.isArray(alternatives) ||
      alternatives.some(x => x !== true && x !== false && x !== null) ||
      typeof exhaustive !== 'boolean' || typeof gapCanRepair !== 'boolean' || !Array.isArray(evidence)) {
    throw new TypeError('Invalid VAPS rule input');
  }
  // Pending is reserved for a declared unresolved dependency on an editable gap.
  // A gap elsewhere cannot rescue a proven fixed local disagreement.
  let state = 'ambiguous';
  if (gapCanRepair) state = 'pending';
  else if (exhaustive && alternatives.length && alternatives.every(x => x === true)) state = 'satisfied';
  else if (exhaustive && alternatives.length && alternatives.every(x => x === false)) state = 'violated';
  return {id, state, coverage: exhaustive && alternatives.length && !alternatives.includes(null) ? 'complete' : 'incomplete',
    alternatives: [...alternatives], evidence: structuredClone(evidence),
    scope: 'declared-rule-only'};
}
