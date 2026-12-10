// SPDX-License-Identifier: AGPL-3.0-only
// Dependency-free evaluation orchestration; no model or data loading side effects.
import {localAgreementModule} from './local-agreement.mjs';
import {morphologyTokens, readingsFromAnalyses} from './morphology.mjs';
import {assertJson, validateModuleResult, validateEvaluationResult} from './contracts.mjs';
export {CAPABILITIES, validateModuleResult, validateEvaluationResult} from './contracts.mjs';
export const VERSION = '0.1.0';
export const DIMENSIONS = Object.freeze(['morphological', 'structural', 'contextual',
  'frequency', 'semantic', 'stylistic', 'diversity', 'personalPreference', 'completionPotential']);
const clone = value => structuredClone(value);
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
export function defineProfile(input) {
  assertJson(input);
  const p = clone(input);
  if (!p || typeof p.id !== 'string' || !p.id || p.version !== VERSION ||
      typeof p.task !== 'string' || !p.task || !Array.isArray(p.modules) ||
      !p.modules.length || new Set(p.modules).size !== p.modules.length ||
      p.modules.some(id => !DIMENSIONS.includes(id)) ||
      !['none', 'weighted-mean'].includes(p.combination)) throw new TypeError('Invalid evaluation profile');
  if (p.combination === 'weighted-mean') {
    if (!p.weights || Object.keys(p.weights).length !== p.modules.length ||
        p.modules.some(id => !Number.isFinite(p.weights[id]) || p.weights[id] <= 0)) {
      throw new TypeError('Every enabled module requires a positive finite weight');
    }
  }
  return freeze(p);
}
export const PROFILES = freeze({
  diagnostics: defineProfile({id: 'language-diagnostics', version: VERSION,
    task: 'English text diagnostics; experimental, not calibrated language quality',
    modules: [...DIMENSIONS], combination: 'none'}),
  repetition: defineProfile({id: 'repetition-only', version: VERSION,
    task: 'English lexical repetition diagnostic; not grammar or semantics',
    modules: ['diversity'], combination: 'none'})
});

// Offsets are UTF-16 string offsets, suitable for JS text selection. English only.
export function tokenize(text) {
  return [...text.matchAll(/[A-Za-z]+(?:['’\-][A-Za-z]+)*/g)].map(m => ({
    surface: m[0], key: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length
  }));
}
const contextFields = (scope, status = 'applicable', reason = 'Within declared diagnostic scope') => ({
  applicability: {status, scope, reason}, coverage: {evaluated:null,total:null,unit:'tokens'},
  provenance: [], rawMetrics: []
});
const unknown = reason => ({status: 'unknown', score: null, evidence: [], reason,
  ...contextFields('text','unknown',reason)});

export function diversityModule({tokens, stage}) {
  if (stage === 'partial') return {status: 'pending', score: null, evidence: [], reason: 'Incomplete text: final repetition is not determined',
    ...contextFields('complete-text','not-applicable','Final repetition requires complete text')};
  if (!tokens.length) return unknown('No supported English tokens');
  const positions = new Map();
  tokens.forEach((t, i) => {
    if (!positions.has(t.key)) positions.set(t.key, []);
    positions.get(t.key).push(i);
  });
  return {status: 'available', score: positions.size / tokens.length,
    ...contextFields('supported-English-tokens'),
    coverage: {evaluated:tokens.length,total:tokens.length,unit:'supported-tokens'},
    provenance: [{id:'rever:type-token-ratio',version:VERSION}],
    rawMetrics: [{id:'type-token-ratio',value:positions.size / tokens.length,unit:'ratio',direction:'higher'}],
    evidence: [{metric: 'type-token-ratio', tokenCount: tokens.length,
      distinctCount: positions.size, repeated: [...positions].filter(([,v]) => v.length > 1)
        .map(([key, indices]) => ({key, indices}))}],
    reason: 'Length-sensitive repetition heuristic; repetition may be intentional'};
}

// A source observation is evidence of a reading, never proof of contextual grammar.
export function morphologicalModule({text, tokens, lexicon}) {
  if (text !== undefined) tokens = morphologyTokens(text);
  if (!lexicon || typeof lexicon.get !== 'function') return unknown('Lexicon dependency unavailable');
  if (!tokens.length) return unknown('No supported English tokens');
  const evidence = tokens.map(token => {
    const record = lexicon.get(token.surface.normalize('NFC'));
    const analyses = record?.analyses ?? [];
    return {token: {...token}, recordId: record?.id ?? null,
      status: analyses.length ? 'source-evidence' : 'unknown',
      analyses: clone(analyses), readings: readingsFromAnalyses(analyses), coverage: clone(record?.coverage ?? {}),
      reason: analyses.length ? 'Alternative lexical readings; no contextual disambiguation' :
        'No detailed analyses; absent or unloaded data is not a malformed word'};
  });
  return {status: evidence.some(e => e.status === 'source-evidence') ? 'available' : 'unknown',
    ...contextFields('lexical-observations'),
    coverage: {evaluated:evidence.filter(e=>e.status === 'source-evidence').length,total:tokens.length,unit:'supported-tokens'},
    provenance: [...new Set(evidence.flatMap(e=>e.analyses.map(a=>a.source)).filter(s=>typeof s === 'string' && s.trim()))]
      .map(id=>({id,version:lexicon.sourceVersions?.[id]??null})),
    score: null, evidence, reason: 'Lexical morphology evidence only; no calibrated word-form quality score'};
}

function constraintsReport(results, stage, verified) {
  if (!Array.isArray(results)) throw new TypeError('constraintResults must be an array');
  const ids = new Set();
  for (const r of results) {
    if (!r || typeof r.id !== 'string' || !r.id || ids.has(r.id) ||
        !['hard', 'soft'].includes(r.strength) || !['pass', 'fail', 'unknown'].includes(r.status)) {
      throw new TypeError('Invalid or duplicate constraint result');
    }
    ids.add(r.id);
    if (r.strength === 'soft' && (!Number.isFinite(r.weight) || r.weight <= 0)) {
      throw new TypeError('Soft constraint requires positive finite weight');
    }
  }
  const hard = results.filter(r => r.strength === 'hard');
  const soft = results.filter(r => r.strength === 'soft');
  const known = soft.filter(r => r.status !== 'unknown');
  const scale = soft.length ? Math.max(...soft.map(r => r.weight)) : 1;
  const total = soft.reduce((s, r) => s + r.weight / scale, 0);
  const knownWeight = known.reduce((s, r) => s + r.weight / scale, 0);
  return {
    eligibility: hard.some(r => r.status === 'fail') ? 'rejected' :
      stage === 'partial' ? 'pending' :
      !verified || hard.some(r => r.status === 'unknown') ? 'unverified' : 'eligible',
    verified, results: clone(results),
    soft: {score: total && known.length === soft.length ?
      known.filter(r => r.status === 'pass').reduce((s, r) => s + r.weight / scale, 0) / total : null,
    coverage: total ? knownWeight / total : null}
  };
}

export function createEvaluator({modules = {}, lexicon = null} = {}) {
  for (const [id, fn] of Object.entries(modules)) {
    if (!DIMENSIONS.includes(id) || typeof fn !== 'function') throw new TypeError('Invalid module adapter');
  }
  const registry = {structural: localAgreementModule, morphological: morphologicalModule, diversity: diversityModule, ...modules};
  return Object.freeze({
    async evaluate({text, stage = 'complete', language = 'en', profile = PROFILES.diagnostics,
      constraintResults = [], constraintsVerified = false, metadata = {}}) {
      if (typeof text !== 'string' || !['complete', 'partial'].includes(stage) || language !== 'en' ||
          typeof constraintsVerified !== 'boolean') throw new TypeError('Invalid evaluation input');
      assertJson(metadata);
      assertJson(constraintResults);
      if (stage === 'complete' && text.includes('◇')) throw new TypeError('Gap text requires partial stage');
      const config = defineProfile(profile);
      const constraints = constraintsReport(constraintResults, stage, constraintsVerified);
      const tokens = tokenize(text);
      const results = {};
      for (const id of config.modules) {
        const fn = registry[id];
        if (!fn) { results[id] = unknown('Module not implemented or adapter not supplied'); continue; }
        try {
          const r = await fn({text, stage, language, tokens: clone(tokens), lexicon, profile: config});
          validateModuleResult(r);
          results[id] = clone(r);
        } catch (error) {
          results[id] = {status: 'error', score: null, evidence: [], reason: String(error?.message ?? error),
            ...contextFields('text','unknown','Adapter failed or returned invalid evidence')};
        }
      }
      const scored = config.modules.filter(id => results[id].status === 'available' && results[id].score !== null);
      let score = null;
      if (config.combination === 'weighted-mean' && scored.length === config.modules.length &&
          constraints.eligibility === 'eligible') {
        // Scale weights to avoid overflow for otherwise valid finite configurations.
        const scale = Math.max(...Object.values(config.weights));
        const total = scored.reduce((s, id) => s + config.weights[id] / scale, 0);
        score = scored.reduce((s, id) => s + results[id].score * (config.weights[id] / scale) / total, 0);
      }
      return freeze(validateEvaluationResult({schemaVersion: VERSION, text, stage, language, profile: config,
        constraints, modules: results, aggregate: {score, scoredModules: scored,
          reason: score === null ? 'No aggregate: diagnostic profile, incomplete scores, or unverified eligibility' :
            'Experimental profile-weighted score; not calibrated against human preference'},
        metadata: clone(metadata)}));
    }
  });
}
