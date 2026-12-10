// SPDX-License-Identifier: AGPL-3.0-only
// RÊVER Linguistic Data System v0.1 — no browser, Node, or network dependency.
export const SCHEMA_VERSION = "0.1.0";

// Deliberately coarse project POS labels, not a claim of verified UD annotation.
const POS = Object.freeze({
  pron:"PRON", det:"DET", prep:"ADP", conj:"CONJ", adv:"ADV", interj:"INTJ",
  adj:"ADJ", n:"NOUN", pl:"NOUN", base:"VERB", third:"VERB", past:"VERB",
  aux:"AUX", proper:"PROPN"
});
const MORPH = Object.freeze({
  pl:{feature:"number",value:"plural"},
  base:{feature:"verbForm",value:"base"},
  third:{feature:"verbForm",value:"thirdPersonSingular"},
  past:{feature:"tense",value:"past"}
});
export const lookupKey = surface => surface.toLowerCase();
export const palindromeKey = surface => surface.replace(/[^A-Za-z]/g,"").toLowerCase();

function sourceWords(text) {
  if (typeof text !== "string") throw new TypeError("Source word list must be text");
  return text.split(/\s+/).filter(Boolean);
}

function addEvidence(record, source, surface, role = null) {
  if (!record.forms.includes(surface)) record.forms.push(surface);
  if (!record.sources.some(x=>x.source===source && x.surface===surface && x.role===role)) {
    record.sources.push({source,surface,role});
  }
}

function hint(record, role) {
  // Only the explicitly role-labelled project groups contribute POS hints.
  // A capitalised spelling from SCOWL is NOT evidence of proper-noun POS.
  if (Object.hasOwn(POS,role)) {
    const tag=POS[role];
    if (!record.pos.some(x=>x.tag===tag && x.role===role)) {
      record.pos.push({tag,role,source:"legacy-core",status:"unverified-hint"});
    }
  }
  if (Object.hasOwn(MORPH,role) && !record.morphology.some(x=>x.role===role)) {
    record.morphology.push({...MORPH[role],role,source:"legacy-core",status:"unverified-hint"});
  }
}

export function buildLexicon({groups, spellings, customWords=[]}) {
  if (!groups || typeof groups!=="object" || Array.isArray(groups)) throw new TypeError("groups must be a role-to-words object");
  if (typeof spellings!=="string") throw new TypeError("spellings must be text");
  if (!Array.isArray(customWords) || customWords.some(w=>typeof w!=="string" || !w.trim())) throw new TypeError("customWords must be nonempty strings");
  const index=new Map();
  const ensure=surface=>{
    const lookup=lookupKey(surface);
    if (!index.has(lookup)) index.set(lookup,{
      schemaVersion:SCHEMA_VERSION,
      id:"en:"+encodeURIComponent(lookup), language:"en", surface, lookupKey:lookup,
      palindromeKey:palindromeKey(surface), forms:[], pos:[], morphology:[],
      lemma:null, frequency:null, phonetics:null, semantics:null, sources:[],
      coverage:{pos:"unknown",morphology:"unknown",lemma:"unknown",frequency:"unknown",phonetics:"unknown",semantics:"unknown"},
      legacy:{roles:[],extended:false}
    });
    return index.get(lookup);
  };
  const legacyRole=(record,role)=>{
    if (!record.legacy.roles.includes(role)) record.legacy.roles.push(role);
  };

  // Maintain the original insertion order and role precedence.
  for (const [role,list] of Object.entries(groups)) {
    for (const surface of sourceWords(list)) {
      const r=ensure(surface);
      addEvidence(r,"legacy-core",surface,role);
      legacyRole(r,role);
      hint(r,role);
    }
  }
  // Deliberately mirror the legacy spelling-extension split and >1 condition.
  for (const surface of spellings.split(" ")) {
    if (surface.length<=1) continue;
    const existed=index.has(lookupKey(surface));
    const r=ensure(surface);
    addEvidence(r,"legacy-scowl",surface);
    if (!existed) {
      legacyRole(r,/^[A-Z]/.test(surface)?"proper":"spelling");
      r.legacy.extended=true;
    }
  }
  for (const surface of customWords) {
    const r=ensure(surface);
    addEvidence(r,"user-custom",surface);
    legacyRole(r,"custom");
  }
  const records=[...index.values()];
  for (const r of records) {
    r.coverage.pos=r.pos.length?"unverified-hint":"unknown";
    r.coverage.morphology=r.morphology.length?"unverified-hint":"unknown";
    for (const a of [r.forms,r.pos,r.morphology,r.sources,r.legacy.roles]) {
      for (const item of a) if (typeof item==="object") Object.freeze(item);
      Object.freeze(a);
    }
    Object.freeze(r.legacy); Object.freeze(r.coverage); Object.freeze(r);
  }
  return Object.freeze({
    schemaVersion:SCHEMA_VERSION, size:records.length,
    // Immutable records protect shared data from applications mutating the index.
    get:surface=>typeof surface==="string"?index.get(lookupKey(surface))??null:null,
    has:surface=>typeof surface==="string"&&index.has(lookupKey(surface)),
    entries:()=>records.values(),
    [Symbol.iterator]:()=>records.values()
  });
}

export function summarizeLexicon(lexicon) {
  const stats={entries:0,extended:0,spellingOnly:0,posHints:0,posUnknown:0,
    morphologyHints:0,morphologyUnknown:0,alphabeticNonLiterary:0,
    sources:{"legacy-core":0,"legacy-scowl":0,"user-custom":0}};
  for (const r of lexicon) {
    stats.entries++;
    if (r.legacy.extended) stats.extended++;
    if (r.legacy.roles.length===1&&r.legacy.roles[0]==="spelling") stats.spellingOnly++;
    stats[r.pos.length?"posHints":"posUnknown"]++;
    stats[r.morphology.length?"morphologyHints":"morphologyUnknown"]++;
    if (/^[a-z]+$/i.test(r.surface)&&!(r.legacy.roles.length===1&&r.legacy.roles[0]==="literary")) stats.alphabeticNonLiterary++;
    for (const id of new Set(r.sources.map(s=>s.source))) stats.sources[id]++;
  }
  return stats;
}

// Exact projection of legacy public word records; no new POS influences ranking.
export function legacyEntries(lexicon) {
  return [...lexicon].map(r=>({
    word:r.surface,key:r.palindromeKey,roles:new Set(r.legacy.roles),
    ...(r.legacy.extended?{extended:true}:{})
  }));
}
