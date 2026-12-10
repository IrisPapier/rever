// SPDX-License-Identifier: AGPL-3.0-only
const operations = ['completionRows', 'searchHints', 'internalBridges', 'exploreTrie', 'placementSearch'];

function draftText(row) {
  const text = Array.isArray(row.draft) ? row.draft.join('◇') : row.draft;
  if (typeof text !== 'string') throw new TypeError('Palindrome row is missing its draft text');
  return text;
}

/**
 * Wraps the existing search interface. A constraint plan and explicit target bindings
 * are optional. Validation produces a parallel report and leaves the result untouched.
 */
export function createPalindromeSearchAdapter(engine = globalThis) {
  for (const name of operations) {
    if (typeof engine?.[name] !== 'function') throw new TypeError('Missing palindrome operation: ' + name);
  }

  function observe(name, result, options) {
    const {plan, bindTargets} = options;
    if (!plan) return {result, checks: null};
    if (typeof bindTargets !== 'function') throw new TypeError('A constraint plan requires a target binder');

    const rows = name === 'exploreTrie' ? result.rows : result;
    const checks = rows.map((row, index) => {
      const text = draftText(row);
      const stage = text.includes('◇') ? 'partial' : 'complete';
      const bindings = bindTargets({operation:name, index, text, stage});
      const evaluationInput = plan.prepareEvaluationInput({text, stage, bindings});
      const hard = evaluationInput.constraintResults.filter(item => item.strength === 'hard');
      let disposition = 'retain-verified';
      if (stage === 'partial' || hard.some(item => item.status === 'unknown')) disposition = 'retain-unverified';
      if (hard.some(item => item.status === 'fail')) disposition = 'reject';
      return {index, disposition, evaluationInput};
    });
    return {result, checks};
  }

  return Object.freeze({
    run(name, args, options = {}) {
      if (!operations.includes(name) || name === 'placementSearch') throw new TypeError('Unknown synchronous palindrome operation');
      const rows = engine[name](...args);
      // An internal bridge deliberately opens a new gap in an existing fragment.
      // It is an editing proposal, never an ordinary completion or Evaluation input.
      if (name === 'internalBridges') return {
        result: [], checks: options.plan ? [] : null, editSuggestions: rows
      };
      return observe(name, rows, options);
    },
    *placementSearch(args, options = {}) {
      const result = yield* engine.placementSearch(...args);
      return observe('placementSearch', result, options);
    }
  });
}

// Existing C6 module consumers may still request the named browser registry.
if (typeof window !== 'undefined' && !window.reverPalindromeSearch &&
    operations.every(name => typeof window[name] === 'function')) {
  window.reverPalindromeSearch = Object.freeze(Object.fromEntries(operations.map(name => [name,window[name]])));
}
