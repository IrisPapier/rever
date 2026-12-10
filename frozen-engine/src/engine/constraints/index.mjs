// SPDX-License-Identifier: AGPL-3.0-only
import schema from './schema.mjs';
import {normalizeReadings} from './readings.mjs';

const norm = s => s.normalize('NFC');
const fold = s => norm(s).toLowerCase().normalize('NFC');
const compareText = (s, p) => p.orthography.caseSensitive ? norm(s) : fold(s);
const lexical = c => ['pos', 'lemma', 'morphology'].includes(c.kind);
const values = {
  number: ['singular', 'plural'], verbForm: ['base', 'finite', 'infinitive', 'participle', 'gerund'],
  tense: ['past', 'present', 'future'], degree: ['positive', 'comparative', 'superlative'],
  person: ['first', 'second', 'third']
};
// Implements exactly the keywords used by the frozen atomic schema, not a general JSON Schema engine.
function conforms(x, s) {
  if (s.$ref) return conforms(x, schema.$defs[s.$ref.split('/').at(-1)]);
  if ('const' in s && x !== s.const) return false;
  if (s.enum && !s.enum.includes(x)) return false;
  if (s.type && !({object: x !== null && typeof x === 'object' && !Array.isArray(x),
    array: Array.isArray(x), string: typeof x === 'string', boolean: typeof x === 'boolean',
    number: typeof x === 'number' && Number.isFinite(x), integer: Number.isSafeInteger(x)})[s.type]) return false;
  if (s.minLength !== undefined && Array.from(x).length < s.minLength) return false;
  if (s.minimum !== undefined && x < s.minimum) return false;
  if (s.exclusiveMinimum !== undefined && x <= s.exclusiveMinimum) return false;
  if (s.required?.some(k => !Object.hasOwn(x, k))) return false;
  if (s.properties) {
    if (s.additionalProperties === false && Object.keys(x).some(k => !Object.hasOwn(s.properties, k))) return false;
    if (Object.entries(s.properties).some(([k, v]) => Object.hasOwn(x, k) && !conforms(x[k], v))) return false;
  }
  if (s.items && (x.length < (s.minItems ?? 0) || Array.from(x).some(v => !conforms(v, s.items)) ||
    (s.uniqueItems && new Set(x).size !== x.length))) return false;
  if (s.allOf && !s.allOf.every(v => conforms(x, v))) return false;
  if (s.oneOf && s.oneOf.filter(v => conforms(x, v)).length !== 1) return false;
  if (s.not && conforms(x, s.not)) return false;
  if (s.if && !conforms(x, conforms(x, s.if) ? (s.then ?? {}) : (s.else ?? {}))) return false;
  return true;
}
function tokens(pattern) {
  const out = []; let escape = false;
  for (const ch of norm(pattern)) {
    if (escape) { out.push({literal: ch}); escape = false; }
    else if (ch === '\\') escape = true;
    else out.push(ch === '*' || ch === '?' ? ch : {literal: ch});
  }
  if (escape) throw new TypeError('pattern ends with an escape');
  return out;
}
export function validateConstraint(c) {
  if (!conforms(c, schema)) return {valid: false, errors: ['atomic schema violation']};
  const errors = [];
  if (c.kind === 'length' && c.params.min > c.params.max) errors.push('min exceeds max');
  if (c.kind === 'pattern') { try { tokens(c.params.text); } catch (e) { errors.push(e.message); } }
  if (c.kind === 'morphology' && !values[c.params.feature].includes(c.params.value)) errors.push('unsupported morphology value');
  return {valid: errors.length === 0, errors};
}
export function wildcardMatch(surface, pattern, caseSensitive = true) {
  const chars = Array.from(norm(surface));
  const eq = (a, b) => caseSensitive ? a === b : fold(a) === fold(b);
  let prev = Array(chars.length + 1).fill(false); prev[0] = true;
  for (const t of tokens(pattern)) {
    const next = Array(chars.length + 1).fill(false); next[0] = t === '*' && prev[0];
    for (let j = 1; j <= chars.length; j++) next[j] = t === '*' ? (prev[j] || next[j - 1]) :
      prev[j - 1] && (t === '?' || eq(chars[j - 1], t.literal));
    prev = next;
  }
  return prev[chars.length];
}
function spelling(c, surface) {
  if (typeof surface !== 'string') return 'unknown';
  const p = c.params, original = norm(surface);
  let ok;
  if (c.kind === 'length') {
    const n = p.unit === 'letters' ? (original.match(/\p{L}/gu) ?? []).length : Array.from(original).length;
    ok = n >= p.min && n <= p.max;
  } else if (c.kind === 'pattern') ok = wildcardMatch(original, p.text, p.orthography.caseSensitive);
  else {
    const s = compareText(original, p), t = compareText(p.text ?? p.letters, p);
    switch (c.kind) {
      case 'startsWith': ok = s.startsWith(t); break;
      case 'endsWith': ok = s.endsWith(t); break;
      case 'contains': ok = s.includes(t); break;
      case 'excludes': ok = !s.includes(t); break;
      case 'atPosition': ok = compareText(Array.from(original).slice(p.index, p.index + Array.from(norm(p.text)).length).join(''), p) === t; break;
      case 'anagram': case 'letterPool': {
        // Literal NFC code-point multisets: punctuation is retained, no implicit blank tiles.
        const bag = new Map(); for (const ch of t) bag.set(ch, (bag.get(ch) ?? 0) + 1);
        ok = true; for (const ch of s) { const n = bag.get(ch) ?? 0; if (!n) { ok = false; break; } bag.set(ch, n - 1); }
        if (c.kind === 'anagram') ok &&= Array.from(s).length === Array.from(t).length;
        break;
      }
    }
  }
  return ok ? 'pass' : 'fail';
}
function readingStatus(c, r) {
  const p = c.params;
  if (r.status !== 'source-attested' && r.status !== 'verified') return 'unknown';
  if (c.kind === 'pos') return !Array.isArray(r.pos) || !r.pos.length ? 'unknown' : p.tags.some(t => r.pos.includes(t)) ? 'pass' : 'fail';
  if (c.kind === 'lemma') return typeof r.lemma !== 'string' || !r.lemma.length ? 'unknown' :
    compareText(r.lemma, p) === compareText(p.text, p) ? 'pass' : 'fail';
  const v = r.morphology?.[p.feature];
  if (typeof v !== 'string' || !values[p.feature].includes(v)) return 'unknown';
  return v === p.value ? 'pass' : 'fail';
}
const and = states => states.includes('fail') ? 'fail' : states.includes('unknown') ? 'unknown' : 'pass';
function joint(cs, candidate) {
  if (!cs.length) return 'pass';
  const rs = candidate.analyses ?? [];
  const states = rs.map(r => and(cs.map(c => readingStatus(c, r))));
  if (states.includes('pass')) return 'pass';
  // Unlisted readings may exist. A loaded pack is not a closed inventory of all senses.
  return candidate.analysesComplete === true && states.length && states.every(s => s === 'fail') ? 'fail' : 'unknown';
}
function pairConflict(a, b) {
  const p = a.params, q = b.params;
  if (a.kind === 'length' && b.kind === 'length' && p.unit === q.unit)
    return Math.max(p.min, q.min) > Math.min(p.max, q.max);
  if (a.kind === 'morphology' && b.kind === 'morphology' && p.feature === q.feature) return p.value !== q.value;
  // ASCII-only spelling proofs avoid unsound Unicode case expansion/normalization assumptions.
  if (!p.text || !q.text || !/^[\x20-\x7e]+$/.test(p.text + q.text)) return false;
  const strict = p.orthography?.caseSensitive && q.orthography?.caseSensitive;
  const x = strict ? p.text : fold(p.text), y = strict ? q.text : fold(q.text);
  if (a.kind === b.kind && ['startsWith', 'endsWith'].includes(a.kind)) {
    const method = a.kind;
    return x.length <= y.length ? !y[method](x) : !x[method](y);
  }
  if (b.kind === 'excludes' && ['contains', 'startsWith', 'endsWith', 'atPosition'].includes(a.kind)) {
    if (q.orthography.caseSensitive && !p.orthography.caseSensitive) return false;
    return x.includes(y);
  }
  if (a.kind === 'excludes' && b.kind !== 'excludes') return pairConflict(b, a);
  if (a.kind === 'lemma' && b.kind === 'lemma') return x !== y;
  return false;
}
export function validateConstraints(cs) {
  if (!Array.isArray(cs)) return {valid: false, errors: [{reason: 'expected array'}], conflicts: []};
  const errors = [], seen = new Set();
  Array.from(cs).forEach((c, index) => {
    const v = validateConstraint(c);
    if (!v.valid) errors.push({index, errors: v.errors});
    if (c && seen.has(c.id)) errors.push({index, reason: 'duplicate id'});
    seen.add(c?.id);
  });
  const conflicts = [];
  if (!errors.length) for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++)
    if (cs[i].strength === 'hard' && cs[j].strength === 'hard' && pairConflict(cs[i], cs[j]))
      conflicts.push({ids: [cs[i].id, cs[j].id], reason: 'provably incompatible hard constraints'});
  return {valid: !errors.length, errors, conflicts};
}
function normalizeCandidate(raw){
  return {...raw, analyses: (raw.analyses ?? []).filter(r => r &&
    (r.surface === undefined || (typeof r.surface === 'string' && typeof raw.surface === 'string' && norm(r.surface) === norm(raw.surface)))).flatMap(normalizeReadings)};
}
// Trusted inventory scans evaluate the same predicates with one validation
// per query. Callers still return the ordinary full witness for displayed rows.
export function compileInventoryCheck(rules){
  const check=validateConstraints(rules);
  if(!check.valid||check.conflicts.length||rules.some(c=>c.strength!=='hard'))throw TypeError('invalid inventory filters');
  const written=rules.filter(c=>!lexical(c)),readings=rules.filter(lexical);
  return (surface,recordFor)=>{
    if(!written.every(c=>spelling(c,surface)==='pass'))return false;
    if(!readings.length)return true;
    const record=recordFor(surface);
    return joint(readings,normalizeCandidate({surface,analyses:record?.analyses??[]}))==='pass';
  };
}
export function evaluateConstraints(cs, input) {
  const configuration = validateConstraints(cs);
  if (!configuration.valid || configuration.conflicts.length) return {configuration, status: 'invalid', results: []};
  const raw = typeof input === 'string' ? {surface: input} : (input ?? {});
  const candidate=normalizeCandidate(raw);
  const hardLexical = cs.filter(c => c.strength === 'hard' && lexical(c));
  const results = cs.map(c => {
    const status = lexical(c) ? joint(c.strength === 'soft' ? [...hardLexical, c] : [c], candidate) : spelling(c, candidate.surface);
    return {id: c.id, strength: c.strength, ...(c.strength === 'soft' ? {weight: c.weight} : {}), status,
      evidence: {surface: candidate.surface ?? null, candidateId: candidate.id ?? null,
        ...(lexical(c) ? {readings: (candidate.analyses ?? []).map((r, index) => ({index, source: r.source ?? null,
          reference: r.id ?? r.eui ?? null, status: readingStatus(c, r)}))} : {})},
      reason: status === 'unknown' ? 'insufficient compatible evidence' : 'predicate evaluated'};
  });
  const jointStatus = joint(hardLexical, candidate);
  return {configuration, status: and([...results.filter(r => r.strength === 'hard').map(r => r.status), jointStatus]),
    jointLexicalStatus: jointStatus, results};
}
