// SPDX-License-Identifier: AGPL-3.0-only
// C5: transport and orchestration boundary; no candidate generation or language scoring.
import {evaluateConstraints, validateConstraints} from './index.mjs';
import {checkExtension, reservedExtensionResult} from './extensions.mjs';
export const INTERFACE_VERSION = '0.1.0';
const RESERVED = '$c5:';
const lexical = c => ['pos', 'lemma', 'morphology'].includes(c.kind);
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
function assertJson(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (!value || typeof value !== 'object' || seen.has(value) ||
      (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)) throw new TypeError('Expected finite acyclic JSON');
  seen.add(value);
  for (const child of Object.values(value)) assertJson(child, seen);
  seen.delete(value);
}
function frozen(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); }
  return value;
}
function snapshot(value) { assertJson(value); return frozen(structuredClone(value)); }
function candidateCheck(c) {
  assertJson(c);
  if (!c || c.schemaVersion !== INTERFACE_VERSION || !nonempty(c.id) || !nonempty(c.surface) || !Array.isArray(c.analyses) ||
      !c.provenance || !nonempty(c.provenance.source) || !nonempty(c.provenance.reference) ||
      typeof c.analysesComplete !== 'boolean' ||
      !(c.recordId === null || nonempty(c.recordId)) || !(c.lookupKey === null || nonempty(c.lookupKey)))
    throw new TypeError('Invalid candidate identity, surface, provenance or analyses');
  if (c.lookupKey !== null && c.lookupKey.normalize('NFC').toLowerCase() !== c.surface.normalize('NFC').toLowerCase())
    throw new TypeError('Candidate surface does not match record lookup key');
  for (const r of c.analyses) {
    if (!r || !nonempty(r.source) || !nonempty(r.surface) || !nonempty(r.status) ||
        (r.pos !== undefined && (!Array.isArray(r.pos) || r.pos.some(p => !nonempty(p)))) ||
        (r.lemma !== undefined && r.lemma !== null && typeof r.lemma !== 'string') ||
        (r.morphology !== undefined && (!r.morphology || Array.isArray(r.morphology) || typeof r.morphology !== 'object')))
      throw new TypeError('Every analysis requires source, original surface and evidence status');
  }
  return c;
}
// surface is mandatory: a normalized lookupKey or representative record must not silently supply it.
// provenance is the caller's assertion of where this exact candidate surface came from.
export function createSearchCandidate({id, surface, provenance, record = null, analysesComplete = false}) {
  assertJson({id, surface, provenance, record, analysesComplete});
  const c = {schemaVersion:INTERFACE_VERSION, id, surface, provenance,
    recordId:record?.id ?? null, lookupKey:record?.lookupKey ?? null,
    analyses:record?.analyses ?? [], analysesComplete};
  candidateCheck(c);
  return snapshot(c);
}
const checkStage = stage => {
  if (!['complete','partial'].includes(stage)) throw new TypeError('Invalid candidate stage');
};
function report(constraints, candidate, stage) {
  if (stage === 'complete') return evaluateConstraints(constraints, candidate);
  // C5 has no monotonic partial-word proofs. Defer all predicates to prevent premature pruning.
  return {configuration:validateConstraints(constraints), status:constraints.some(c => c.strength === 'hard') ? 'unknown' : 'pass',
    jointLexicalStatus:constraints.some(c => c.strength === 'hard' && lexical(c)) ? 'unknown' : 'pass',
    results:constraints.map(c => ({id:c.id,strength:c.strength,...(c.strength === 'soft' ? {weight:c.weight} : {}),
      status:'unknown',evidence:{surface:candidate.surface,candidateId:candidate.id},reason:'Partial target requires final revalidation'}))};
}
const disposition = (r, stage) => stage === 'partial' ? 'retain-unverified' :
  r.status === 'fail' ? 'reject' : r.status === 'unknown' ? 'retain-unverified' : 'retain-verified';
const isBoundary = (s, at) => !(at > 0 && at < s.length &&
  /[\uD800-\uDBFF]/.test(s[at-1]) && /[\uDC00-\uDFFF]/.test(s[at]));

// Each target owns one conjunction of word constraints. All constraint IDs are plan-global.
// Reserved multi-target declarations live alongside word targets, never inside their atomic sets.
export function createConstraintPlan(input) {
  if (!input || typeof input !== 'object' ||
      Object.keys(input).some(k => !['id','targets','extensions','schemaVersion'].includes(k)) ||
      (Object.hasOwn(input,'schemaVersion') && input.schemaVersion !== INTERFACE_VERSION))
    throw new TypeError('Unknown constraint plan field or version');
  const {id, targets, extensions = []} = input;
  assertJson({id, targets, extensions});
  if (!nonempty(id) || !Array.isArray(targets) || !Array.isArray(extensions)) throw new TypeError('Invalid constraint plan');
  const ids = new Set(), targetIds = new Set();
  for (const target of targets) {
    if (!target || !nonempty(target.id) || targetIds.has(target.id) || !Array.isArray(target.constraints))
      throw new TypeError('Invalid or duplicate target');
    if (Object.keys(target).some(k => !['id','constraints'].includes(k))) throw new TypeError('Unknown target field');
    targetIds.add(target.id);
    const v = validateConstraints(target.constraints);
    if (!v.valid || v.conflicts.length) throw new TypeError(`Invalid/conflicting constraints for target ${target.id}: ${JSON.stringify(v)}`);
    for (const c of target.constraints) {
      if (!nonempty(c.id) || c.id.startsWith(RESERVED) || ids.has(c.id)) throw new TypeError('Duplicate or reserved constraint ID');
      ids.add(c.id);
    }
  }
  for (const extension of extensions) {
    checkExtension(extension,targetIds);
    if (extension.id.startsWith(RESERVED) || ids.has(extension.id)) throw new TypeError('Duplicate or reserved constraint ID');
    ids.add(extension.id);
  }
  const definition = snapshot({schemaVersion:INTERFACE_VERSION,id,targets,...(extensions.length ? {extensions} : {})});
  const reserved = definition.extensions ?? [];
  const hardExtensions = reserved.filter(extension => extension.strength === 'hard').map(extension => extension.id);
  const byId = new Map(definition.targets.map(t => [t.id,t]));
  const api = {
    definition,
    inspectCandidate({targetId, candidate, stage = 'complete'}) {
      checkStage(stage); candidateCheck(candidate);
      if (stage === 'complete' && candidate.surface.includes('◇')) throw new TypeError('Gap candidate requires partial stage');
      const target = byId.get(targetId);
      if (!target) throw new TypeError('Unknown target ID');
      const r = report(target.constraints,candidate,stage);
      const planDisposition = hardExtensions.length && r.status !== 'fail' ?
        'retain-unverified' : disposition(r,stage);
      return snapshot({schemaVersion:INTERFACE_VERSION,planId:id,targetId,stage,candidate,
        disposition:planDisposition,validation:r,...(hardExtensions.length ? {pendingHardExtensions:hardExtensions} : {})});
    },
    prepareEvaluationInput({text, stage = 'complete', bindings, metadata = {}}) {
      checkStage(stage); assertJson({text,bindings,metadata});
      if (typeof text !== 'string' || !Array.isArray(bindings) || !metadata || Array.isArray(metadata) || typeof metadata !== 'object')
        throw new TypeError('Invalid evaluation text, bindings or metadata');
      if (stage === 'complete' && text.includes('◇')) throw new TypeError('Gap text requires partial stage');
      const bound = new Map(), constraintResults = [], checks = [];
      for (const b of bindings) {
        if (!b || !byId.has(b.targetId) || bound.has(b.targetId)) throw new TypeError('Unknown or duplicate binding');
        candidateCheck(b.candidate);
        const {start,end} = b.span ?? {};
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= end || end > text.length ||
            !isBoundary(text,start) || !isBoundary(text,end) || text.slice(start,end) !== b.candidate.surface)
          throw new TypeError('Binding must match the exact final UTF-16 text span');
        const target = byId.get(b.targetId), r = report(target.constraints,b.candidate,stage);
        const binding = {targetId:b.targetId,candidateId:b.candidate.id,recordId:b.candidate.recordId,
          lookupKey:b.candidate.lookupKey,span:{start,end},provenance:b.candidate.provenance};
        bound.set(b.targetId,binding);
        constraintResults.push(...r.results.map(item => ({...item,evidence:{...item.evidence,binding}})));
        const hardLexical = target.constraints.filter(c => c.strength === 'hard' && lexical(c));
        // Preserve C4's existential SAME-reading gate. Atomic passes alone cannot prove a conjunction.
        if (hardLexical.length > 1) constraintResults.push({id:RESERVED + 'joint:' + encodeURIComponent(b.targetId),
          strength:'hard',status:r.jointLexicalStatus,
          reason:'All hard lexical constraints require one compatible reading',
          evidence:{binding,constraintIds:hardLexical.map(c => c.id),jointLexicalStatus:r.jointLexicalStatus,
            analyses:b.candidate.analyses,analysesComplete:b.candidate.analysesComplete}});
        checks.push({targetId:b.targetId,status:r.status});
      }
      if (bound.size !== definition.targets.length) throw new TypeError('Every declared target requires exactly one binding');
      for (const extension of reserved) constraintResults.push(reservedExtensionResult(extension,bound,stage));
      // Recomputed against exact text and the complete frozen plan, including the empty-plan case.
      // verified describes coverage of validation, not PASS; E must still honor fail/unknown.
      return snapshot({text,stage,language:'en',constraintResults,constraintsVerified:stage === 'complete',
        metadata:{...metadata,c5:{schemaVersion:INTERFACE_VERSION,plan:definition,checks}}});
    },
    async evaluate(evaluator, {text, stage = 'complete', bindings, metadata = {}, profile} = {}) {
      if (!evaluator || typeof evaluator.evaluate !== 'function') throw new TypeError('Evaluation adapter required');
      const input = api.prepareEvaluationInput({text,stage,bindings,metadata});
      return evaluator.evaluate({...input,...(profile === undefined ? {} : {profile})});
    }
  };
  return Object.freeze(api);
}
