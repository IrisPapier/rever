// SPDX-License-Identifier: AGPL-3.0-only
const letterPhones=['EY','B IY','S IY','D IY','IY','EH F','JH IY','EY CH','AY','JH EY','K EY','EH L','EH M',
  'EH N','OW','P IY','K Y UW','AA R','EH S','T IY','Y UW','V IY','D AH B AH L Y UW','EH K S','W AY','Z IY'];

export function pronunciationVariants(key, variants, analyses) {
  if (!/^[a-z]{2,4}$/iu.test(key)) return variants;
  const upper=key.toUpperCase();
  if (!analyses.some(a=>a.surface===upper)||!analyses.some(a=>a.surface===key.toLowerCase())) return variants;
  const spelled=[...upper].map(letter=>letterPhones[letter.charCodeAt(0)-65]).join(' ');
  const readsAsLetters=value=>(Array.isArray(value)?value.join(' '):value).replace(/[012]/gu,'')===spelled;
  const match=variants.filter(p=>readsAsLetters(p)===(key===upper));
  return match.length?match:variants;
}

const personalFamilies = [
  ['I','me','my','mine','myself'],
  ['you','your','yours','yourself','yourselves'],
  ['he','him','his','himself'],
  ['she','her','hers','herself'],
  ['it','its','itself'],
  ['we','us','our','ours','ourselves'],
  ['they','them','their','theirs','themselves','themself']
];
const esdbRoles={pn1:'object',pnd:'possessive-determiner',pnp:'possessive-pronoun',pnr0:'reflexive',pnrs:'reflexive'};
const relativeForms = new Set(['who','whom','whose','which','that']);
const reciprocals = new Map([['each other','each other'],['one another','one another'],
  ["each other's",'each other'],["one another's",'one another']]);

export function pronounFamily(key) {
  const lower=key.toLowerCase();
  if(/^[A-Z]{2,}$/u.test(key)) return [];
  return (personalFamilies.find(family=>family.some(form=>form.toLowerCase()===lower))??[])
    .filter(form=>form.toLowerCase()!==lower);
}

function categoryFor(reading, family) {
  const attributes=reading.attributes??[];
  if(attributes.includes('reflexive') || ['pnr0','pnrs'].includes(reading.observation.rawPos)) return 'reflexive';
  if(reading.fields?.interrogative) return 'interrogative';
  if(attributes.includes('demonstrative')) return 'demonstrative';
  if(attributes.some(a=>a.endsWith('indefinite')||a==='universal')) return 'indefinite';
  return family.length?'personal':'pronoun';
}

export function pronounReadings(key, lexicon) {
  if (/^[A-Z]{2,}$/u.test(key)) return [];
  const lower=key.toLowerCase().replaceAll('’',"'").replace(/\s+/gu,' ');
  const reciprocal=reciprocals.get(lower);
  if(reciprocal) return [{category:'reciprocal',role:reciprocal===lower?'object':'possessive-determiner',
    lemma:reciprocal,person:null,number:null,source:'British Council',recordId:null}];
  const readings=lexicon.morphology(key).readings.filter(r=>r.observation.pos.includes('PRON') &&
    !/^[A-Z]{2,}$/u.test(r.observation.surface) && r.observation.surface.toLowerCase()===lower);
  const family=pronounFamily(key);
  const esdb=readings.filter(r=>r.source==='esdb');
  const specialist=readings.filter(r=>r.source==='specialist');
  const lemma=esdb[0]?.observation.lemma??lower;
  const results=new Map();
  const add=reading=>{
    const id=JSON.stringify([reading.category,reading.role,reading.person,reading.number]);
    if(!results.has(id)) results.set(id,reading);
  };
  if(specialist.length) {
    for(const row of specialist) {
      const category=categoryFor(row,family);
      const {person=null,number=null}=row.sourceAgreement??{};
      add({category,role:row.role,person,number,lemma,source:'SPECIALIST',recordId:row.recordId,
        attributes:row.attributes??[],status:row.status});
    }
  } else {
    for(const row of esdb) {
      const raw=row.observation.rawPos;
      const category=categoryFor(row,family);
      const role=esdbRoles[raw]??(raw==='pn0'&&family.length?'subject':null);
      add({category,role,lemma,person:null,number:raw==='pnr0'?'singular':raw==='pnrs'?'plural':null,
        source:'ESDB',recordId:row.recordId,status:row.status});
    }
  }
  if(relativeForms.has(lower) && results.size) add({category:'relative',role:null,lemma,
    person:null,number:null,source:'British Council',recordId:null});
  return [...results.values()];
}

const uppercaseWord = surface => /^(?=.*[A-Z]{2})[A-Z.0-9-]+$/u.test(surface);
const cleanSurface = surface => surface.normalize('NFC').replace(/[‘’ʼ]/gu,"'")
  .replace(/[‐‑‒–—]/gu,'-').replace(/\s+/gu,' ');
const unique = values => [...new Set(values.filter(Boolean))];
const nameClass = new Set(['person','name','name?']);

function selectCase(analyses, surface) {
  const exact=analyses.filter(row=>cleanSurface(row.surface)===surface);
  if(exact.length) return exact;
  const folded=surface.toLowerCase();
  return analyses.filter(row=>cleanSurface(row.surface).toLowerCase()===folded && !uppercaseWord(row.surface));
}

function wordnetSenses(row, lexicon, viaLemma) {
  return row.senses.flatMap(reference=>{
    const sense=lexicon.synset(reference.synset);
    if(!sense?.definition?.some(value=>typeof value==='string' && value.trim())) return [];
    return [{...sense,id:reference.synset,surface:row.surface,pos:row.pos,source:'WordNet',viaLemma}];
  });
}

function sourceReadings(rows, names) {
  const entries = new Map();
  function add({pos,lemma,surface,source,references,notes,usage}) {
    const id=JSON.stringify([pos,lemma,surface]);
    const current=entries.get(id);
    if(current){
      current.sources=unique([...current.sources,source]);
      current.references=unique([...current.references,...references]);
      current.notes=unique([...current.notes,notes]);
      current.usage=unique([...current.usage,usage]);
    } else {
      entries.set(id,{pos,lemma,surface,sources:[source],references,notes:unique([notes]),usage:unique([usage])});
    }
  }
  for(const row of rows) {
    const tags=row.rawPos==='abbr'?['ABBR',...row.pos]:row.pos;
    for (const pos of tags.length?tags:['UNCLASSIFIED']) {
      add({pos:nameClass.has(row.posClass)&&pos==='NOUN'?'PROPN':pos,lemma:row.lemma,surface:row.surface,
        source:row.source,references:unique([row.eui,row.wordId]),notes:row.definitionNote,usage:row.usageNote});
    }
  }
  for(const name of names) {
    add({pos:'PROPN',lemma:name.surface,surface:name.surface,source:name.source,references:[],notes:null,usage:null});
  }
  return [...entries.values()];
}

export function dictionaryEntry(key, lexicon, readNames, readUsage) {
  const normalized=cleanSurface(key);
  const record=lexicon.get(normalized)??(normalized===key?null:lexicon.get(key));
  const observations=record?.analyses??[];
  const lexical=selectCase(observations.filter(row=>row.source!=='wordnet'),normalized);
  const exactAcronym=uppercaseWord(normalized) && lexical.some(row=>row.surface===normalized &&
    (/^[A-Z]{2,}$/u.test(normalized) || row.rawPos==='abbr' || row.posClass?.startsWith('abbr')));
  const wordnet=observations.filter(row=>row.source==='wordnet' && (!exactAcronym || row.surface===normalized));
  const direct=selectCase(wordnet,normalized);
  const senses=direct.flatMap(row=>wordnetSenses(row,lexicon,null));
  const represented=new Set(senses.flatMap(sense=>sense.pos));
  const links=new Map();
  for(const row of lexical) {
    if(!row.lemma || row.lemma.toLowerCase()===normalized.toLowerCase()) continue;
    for(const pos of row.pos) {
      if(represented.has(pos)||!['NOUN','VERB','ADJ','ADV'].includes(pos)||nameClass.has(row.posClass)) continue;
      if(!links.has(row.lemma)) links.set(row.lemma,new Set());
      links.get(row.lemma).add(pos);
    }
  }
  for(const [lemma,positions] of links) {
    const base=selectCase(lexicon.get(lemma)?.analyses??[],lemma)
      .filter(row=>row.source==='wordnet' && row.pos.some(pos=>positions.has(pos)));
    for(const row of base) senses.push(...wordnetSenses(row,lexicon,lemma));
  }
  const core=lexicon.searchRecord(normalized);
  const spelling=core && (!uppercaseWord(normalized)||core.surface===normalized)?core.surface:null;
  const names=(!lexical.length || /^\p{Lu}\p{Ll}/u.test(normalized)) && !uppercaseWord(normalized) ?
    readNames(normalized) : [];
  const usage=readUsage(normalized);
  const grammar=pronounReadings(normalized,lexicon);
  const phonetics=pronunciationVariants(normalized,record?.phonetics??[],observations);
  const readings=sourceReadings(lexical,names);
  const forms=unique(direct.flatMap(row=>row.forms.map(form=>typeof form==='string'?form:form.writtenForm)));
  return {key,senses:[...new Map(senses.map(sense=>[JSON.stringify([sense.id,sense.pos,sense.viaLemma]),sense])).values()],
    grammar,related:pronounFamily(normalized),phonetics,frequency:record?.frequency??null,forms,readings,usage,spelling,
    coverage:senses.length?'definitions':usage.length||grammar.length?'usage':
      readings.length||spelling||phonetics.length||forms.length?'lexical':'unlisted'};
}
