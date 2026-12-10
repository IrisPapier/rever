// SPDX-License-Identifier: AGPL-3.0-only
// E1: capability ownership is separate from concrete tools and scoring formulas.
export const CAPABILITIES = Object.freeze([
  {id:'morphology', dimension:'morphological', priority:'P0', scope:'token',
    owns:'Lexical POS and form evidence; compatible readings', excludes:'Contextual POS certainty or sentence correctness', dependency:'B lexical analyses'},
  {id:'vaps', dimension:'structural', priority:'P0', scope:'local-relation',
    owns:'Rule-scoped four-state syntactic evidence', excludes:'Hard constraints or a global parser claim', dependency:'Compatible analyses and declared rule dependencies'},
  {id:'harper', dimension:'structural', priority:'P0', scope:'text',
    owns:'Grammar diagnostics with spans and categories', excludes:'Absence of diagnostics as proof of correctness', dependency:'Versioned Harper runtime and configuration'},
  {id:'mlm-pll', dimension:'contextual', priority:'P0', scope:'text',
    owns:'Context likelihood under a pinned model/tokenizer and masking protocol', excludes:'Semantic preservation or probability of grammaticality', dependency:'Model, tokenizer, masking and length policy'},
  {id:'frequency', dimension:'frequency', priority:'P0', scope:'token',
    owns:'Source-specific lexical frequency observations', excludes:'Grammar, style quality or hard vocabulary validity', dependency:'B wordfreq exact lookup'},
  {id:'fusion', dimension:null, priority:'P0', scope:'profile',
    owns:'Explicit normalization, state policy and combination with contributions', excludes:'Compensating hard failures or double-counting evidence silently', dependency:'Profile and module results'},
  {id:'diversity', dimension:'diversity', priority:'P1', scope:'candidate-set',
    owns:'Separate text repetition and candidate-set diversity metrics', excludes:'Automatic rejection of intentional repetition', dependency:'Text/candidate set and metric policy'},
  {id:'gap-aware', dimension:'completionPotential', priority:'P1', scope:'partial-text',
    owns:'Gap-dependent evaluation and completion potential', excludes:'Treating incomplete text as a finished sentence', dependency:'Gap locations and bounded lookahead'},
  ...['semantic','stylistic','personalPreference'].map(dimension => ({id:dimension,dimension,priority:'P2',scope:'text',
    owns:'Reserved extension',excludes:'Any validated capability claim in v0.1',dependency:'Future independently validated adapter'}))
].map(Object.freeze));

export function assertJson(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (!value || typeof value !== 'object' || seen.has(value) ||
      (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)) throw new TypeError('Expected finite, acyclic JSON data');
  seen.add(value);
  for (const item of Object.values(value)) assertJson(item, seen);
  seen.delete(value);
}
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
const count = n => Number.isSafeInteger(n) && n >= 0;
function exactKeys(object, keys) {
  if (!object || Array.isArray(object) || Object.keys(object).length !== keys.length ||
      keys.some(k=>!Object.hasOwn(object,k))) throw new TypeError('Unexpected or missing contract fields');
}
export function validateModuleResult(r) {
  assertJson(r);
  exactKeys(r,['status','score','reason','evidence','applicability','coverage','provenance','rawMetrics']);
  if (!r || !['available','unknown','pending','error'].includes(r.status) || !nonempty(r.reason) ||
      !Array.isArray(r.evidence) || r.evidence.some(e => !e || Array.isArray(e) || typeof e !== 'object') ||
      !Array.isArray(r.provenance) || r.provenance.some(p => !nonempty(p.id) || !(p.version === null || nonempty(p.version))) ||
      !Array.isArray(r.rawMetrics) || r.rawMetrics.some(m => !nonempty(m.id) || !nonempty(m.unit) ||
        !['higher','lower','none'].includes(m.direction) || !(m.value === null || Number.isFinite(m.value)))) {
    throw new TypeError('Invalid module state, evidence, metrics or provenance');
  }
  const a = r.applicability, c = r.coverage;
  exactKeys(a,['status','scope','reason']); exactKeys(c,['evaluated','total','unit']);
  r.provenance.forEach(p=>exactKeys(p,['id','version']));
  r.rawMetrics.forEach(m=>exactKeys(m,['id','value','unit','direction']));
  if (!a || !['applicable','not-applicable','unknown'].includes(a.status) || !nonempty(a.scope) || !nonempty(a.reason) ||
      !c || !nonempty(c.unit) || !(c.evaluated === null || count(c.evaluated)) || !(c.total === null || count(c.total)) ||
      (c.total !== null && c.evaluated !== null && c.evaluated > c.total)) throw new TypeError('Invalid applicability or coverage');
  if (r.status === 'available' && a.status !== 'applicable') throw new TypeError('Available results require declared applicability');
  if (!(r.score === null || (r.status === 'available' && a.status === 'applicable' &&
      Number.isFinite(r.score) && r.score >= 0 && r.score <= 1))) throw new TypeError('Invalid normalized score');
  return r;
}

export function validateEvaluationResult(r) {
  assertJson(r);
  exactKeys(r,['schemaVersion','text','stage','language','profile','constraints','modules','aggregate','metadata']);
  if (r.schemaVersion !== '0.1.0' || typeof r.text !== 'string' || r.language !== 'en' ||
      !['complete','partial'].includes(r.stage) || !r.profile || !Array.isArray(r.profile.modules) ||
      !r.metadata || Array.isArray(r.metadata) || typeof r.metadata !== 'object') throw new TypeError('Invalid evaluation envelope');
  exactKeys(r.modules,r.profile.modules);
  Object.values(r.modules).forEach(validateModuleResult);
  if (!['rejected','pending','unverified','eligible'].includes(r.constraints.eligibility) ||
      typeof r.constraints.verified !== 'boolean' || !Array.isArray(r.constraints.results)) throw new TypeError('Invalid constraint report');
  if (!(r.aggregate.score === null || (r.constraints.eligibility === 'eligible' &&
      Number.isFinite(r.aggregate.score) && r.aggregate.score >= 0 && r.aggregate.score <= 1))) throw new TypeError('Invalid aggregate score');
  return r;
}

// JSON Schema provides a portable structural contract; runtime validation above
// additionally enforces cross-field invariants and finite, serializable evidence.
export const MODULE_RESULT_SCHEMA = {
  $schema:'https://json-schema.org/draft/2020-12/schema', title:'Rêver Module Result v0.1',
  type:'object', additionalProperties:false,
  required:['status','score','reason','evidence','applicability','coverage','provenance','rawMetrics'],
  properties:{
    status:{enum:['available','unknown','pending','error']}, score:{type:['number','null'],minimum:0,maximum:1},
    reason:{type:'string',minLength:1}, evidence:{type:'array',items:{type:'object'}},
    applicability:{type:'object',additionalProperties:false,required:['status','scope','reason'],properties:{
      status:{enum:['applicable','not-applicable','unknown']},scope:{type:'string',minLength:1},reason:{type:'string',minLength:1}}},
    coverage:{type:'object',additionalProperties:false,required:['evaluated','total','unit'],properties:{
      evaluated:{type:['integer','null'],minimum:0},total:{type:['integer','null'],minimum:0},unit:{type:'string',minLength:1}}},
    provenance:{type:'array',items:{type:'object',additionalProperties:false,required:['id','version'],properties:{
      id:{type:'string',minLength:1},version:{type:['string','null'],minLength:1}}}},
    rawMetrics:{type:'array',items:{type:'object',additionalProperties:false,required:['id','value','unit','direction'],properties:{
      id:{type:'string',minLength:1},value:{type:['number','null']},unit:{type:'string',minLength:1},direction:{enum:['higher','lower','none']}}}}
  },
  allOf:[{if:{properties:{status:{enum:['unknown','pending','error']}}},then:{properties:{score:{type:'null'}}}},
    {if:{properties:{status:{const:'available'}}},then:{properties:{applicability:{properties:{status:{const:'applicable'}}}}}}]
};

export const EVALUATION_RESULT_SCHEMA = {
  $schema:'https://json-schema.org/draft/2020-12/schema',title:'Rêver Evaluation Result v0.1',
  type:'object',additionalProperties:false,
  required:['schemaVersion','text','stage','language','profile','constraints','modules','aggregate','metadata'],
  properties:{
    schemaVersion:{const:'0.1.0'},text:{type:'string'},stage:{enum:['complete','partial']},language:{const:'en'},
    profile:{type:'object',required:['id','version','task','modules','combination'],properties:{
      id:{type:'string',minLength:1},version:{const:'0.1.0'},task:{type:'string',minLength:1},
      modules:{type:'array',minItems:1,uniqueItems:true,items:{type:'string'}},
      combination:{enum:['none','weighted-mean']},weights:{type:'object',additionalProperties:{type:'number',exclusiveMinimum:0}}}},
    constraints:{type:'object',additionalProperties:false,required:['eligibility','verified','results','soft'],properties:{
      eligibility:{enum:['rejected','pending','unverified','eligible']},verified:{type:'boolean'},
      results:{type:'array',items:{type:'object',required:['id','strength','status'],properties:{
        id:{type:'string',minLength:1},strength:{enum:['hard','soft']},status:{enum:['pass','fail','unknown']},weight:{type:'number',exclusiveMinimum:0}}}},
      soft:{type:'object',additionalProperties:false,required:['score','coverage'],properties:{
        score:{type:['number','null'],minimum:0,maximum:1},coverage:{type:['number','null'],minimum:0,maximum:1}}}}},
    modules:{type:'object',minProperties:1,additionalProperties:{$ref:'#/$defs/moduleResult'}},
    aggregate:{type:'object',additionalProperties:false,required:['score','scoredModules','reason'],properties:{
      score:{type:['number','null'],minimum:0,maximum:1},scoredModules:{type:'array',uniqueItems:true,items:{type:'string'}},reason:{type:'string',minLength:1}}},
    metadata:{type:'object'}
  },
  $defs:{moduleResult:MODULE_RESULT_SCHEMA}
};
