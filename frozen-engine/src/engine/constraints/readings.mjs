// SPDX-License-Identifier: AGPL-3.0-only
// ESDB labels verified against en-wl/wordlist @ f7f278c, libscowl/_constdata.py.
// No suffix inference. Unmapped labels and SPECIALIST raw bits remain unknown.
const esdb = {
  ns: {number: 'plural'}, nss: {number: 'plural'}, nsp: {number: 'plural'}, nssp: {number: 'plural'},
  v0: {verbForm: 'base'}, vd: {tense: 'past', verbForm: 'finite'},
  vds: {tense: 'past', verbForm: 'finite', number: 'plural'}, vn: {verbForm: 'participle'},
  vg: {verbForm: 'participle'}, vs: {tense: 'present', verbForm: 'finite', number: 'singular', person: 'third'},
  vs2: {tense: 'present', verbForm: 'finite', number: 'singular', person: 'second'},
  vs3: {tense: 'present', verbForm: 'finite', number: 'singular', person: 'third'},
  vss: {tense: 'present', verbForm: 'finite', number: 'plural'},
  aj1: {degree: 'comparative'}, av1: {degree: 'comparative'},
  aj2: {degree: 'superlative'}, av2: {degree: 'superlative'},
  pns: {number: 'plural'}, pnr0: {number: 'singular'}, pnrs: {number: 'plural'}, ds: {number: 'plural'}
};
export function normalizeReading(r) {
  const mapped = r.source === 'esdb' ? esdb[r.rawPos] : null;
  return {...r, morphology: {...mapped, ...r.morphology}};
}

// NLM Lexical Tools inflection bit-mask specification (linked in docs).
// Decode only a single source category. Multiple inflections become separate readings.
const spec = [
  [2, 3, {degree:'comparative'}], [4, 3, {degree:'superlative'}],
  [8, 128, {number:'plural'}], [16, 1028, {verbForm:'participle'}],
  [32, 1092, {tense:'past',verbForm:'finite'}], [64, 1028, {verbForm:'participle'}],
  [128, 1028, {tense:'present',verbForm:'finite',number:'singular',person:'third'}],
  [256, 3, {degree:'positive'}], [512,128,{number:'singular'}],
  [1024,1028,{verbForm:'infinitive'}], [2048,4,{tense:'present',verbForm:'finite'}],
  [4096,68,{tense:'past',verbForm:'finite'}], [8192,4,{tense:'present',verbForm:'finite'}],
  [16384,4,{tense:'present',verbForm:'finite',person:'first',number:'singular'}],
  [32768,4,{tense:'past',verbForm:'finite'}], [65536,4,{tense:'past',verbForm:'finite'}],
  [131072,4,{tense:'past',verbForm:'finite',number:'singular'}],
  [262144,1028,{tense:'present',verbForm:'finite'}], [524288,4,{tense:'present',verbForm:'finite'}],
  [1048576,4,{tense:'past',verbForm:'finite',number:'singular'}],
  [2097152,64,{tense:'present',verbForm:'finite'}],
  [4194304,4,{tense:'present',verbForm:'finite',number:'singular',person:'third'}],
  [8388608,64,{tense:'present',verbForm:'finite'}]
];
export function normalizeReadings(r) {
  if (r.source !== 'specialist' || r.morphology) return [normalizeReading(r)];
  const cat = r.categoryBits, bits = r.inflectionBits;
  if (!Number.isSafeInteger(cat) || cat <= 0 || cat > 1024 || (cat & (cat-1)) ||
      !Number.isSafeInteger(bits) || bits <= 0 || bits >= 16777215) return [r];
  const out = [];
  if (bits & 1) out.push({...r,morphology: [4,64,1024].includes(cat) ? {verbForm:'base'} : {}});
  for (const [bit, cats, morphology] of spec) if ((bits & bit) && (cat & cats)) out.push({...r,morphology,inflectionAlternative:bit});
  return out.length ? out : [r];
}
