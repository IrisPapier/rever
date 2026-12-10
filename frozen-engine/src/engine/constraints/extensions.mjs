// SPDX-License-Identifier: AGPL-3.0-only
// C8 declarations carry scope and intent. Evaluators may be added in a later revision.
export const EXTENSION_VERSION = '0.1.0';

const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const keysAre = (object, keys) => object && !Array.isArray(object) &&
  typeof object === 'object' && Object.keys(object).every(key => keys.includes(key));
const exactKeys = (object, keys) => keysAre(object, keys) && keys.every(key => Object.hasOwn(object, key));
const count = value => Number.isSafeInteger(value) && value >= 0;

const kinds = {
  rhyme: {
    scope:'phonetic', minTargets:2, maxTargets:2,
    validParams: params => exactKeys(params, [])
  },
  syllableCount: {
    scope:'phonetic', minTargets:1, maxTargets:1,
    validParams: params => exactKeys(params, ['min','max']) &&
      count(params.min) && count(params.max) && params.min <= params.max
  },
  stressPattern: {
    scope:'phonetic', minTargets:1,
    validParams: params => exactKeys(params, ['pattern']) &&
      typeof params.pattern === 'string' && /^[012]+$/.test(params.pattern)
  },
  initialSequence: {
    scope:'sequence', minTargets:1,
    validParams: params => exactKeys(params, ['text']) && nonempty(params.text)
  },
  finalSequence: {
    scope:'sequence', minTargets:1,
    validParams: params => exactKeys(params, ['text']) && nonempty(params.text)
  },
  palindrome: {
    scope:'text', minTargets:0, maxTargets:0,
    validParams: params => exactKeys(params, ['projection']) && params.projection === 'ascii-letters'
  }
};

export function checkExtension(declaration, targetIds) {
  const fields = ['schemaVersion','id','scope','strength','kind','targetIds','params'];
  const keys = declaration?.strength === 'soft' ? [...fields,'weight'] : fields;
  if (!exactKeys(declaration,keys) || declaration.schemaVersion !== EXTENSION_VERSION ||
      !nonempty(declaration.id) || !nonempty(declaration.kind) || !['hard','soft'].includes(declaration.strength) ||
      (declaration.strength === 'soft' && !(Number.isFinite(declaration.weight) && declaration.weight > 0))) {
    throw new TypeError('Invalid C8 extension declaration');
  }
  const spec = Object.hasOwn(kinds,declaration.kind) ? kinds[declaration.kind] : null;
  if (!spec || declaration.scope !== spec.scope || !spec.validParams(declaration.params)) {
    throw new TypeError('Unsupported C8 kind, scope or parameters: ' + declaration.id);
  }
  const refs = declaration.targetIds;
  if (!Array.isArray(refs) || refs.length < spec.minTargets || refs.length > (spec.maxTargets ?? Infinity) ||
      new Set(refs).size !== refs.length || [...refs].some(id => !targetIds.has(id))) {
    throw new TypeError('Invalid C8 target references: ' + declaration.id);
  }
}

// Preserve atom ordering and weight. E consumes the same C5 result envelopes.
export function reservedExtensionResult(extension, bindings, stage) {
  return {
    id:extension.id,
    strength:extension.strength,
    ...(extension.strength === 'soft' ? {weight:extension.weight} : {}),
    status:'unknown',
    reason:'Reserved constraint kind has no evaluator',
    evidence:{
      kind:extension.kind,
      scope:extension.scope,
      stage,
      bindings:extension.targetIds.map(id => bindings.get(id))
    }
  };
}
