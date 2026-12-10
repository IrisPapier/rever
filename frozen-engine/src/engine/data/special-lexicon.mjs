// SPDX-License-Identifier: AGPL-3.0-only
// Additive abbreviation/register overlay. No imports or writes to the frozen search engine.
const norm=s=>s.normalize("NFC").replace(/[‘’ʼ]/gu,"'").replace(/[‐‑‒–—]/gu,"-").trim().replace(/\s+/gu," ");
const POS={noun:"NOUN",verb:"VERB",adj:"ADJ",adv:"ADV",prep:"ADP",pron:"PRON",conj:"CONJ",det:"DET",aux:"AUX",modal:"AUX",compl:"SCONJ"};
const policy=Object.freeze({dictionary:true,candidateAdmission:"no-new-admission",semanticUse:"evidence-only",phoneticUse:"existing-resolver-only"});
function add(map,k,v){if(!map.has(k))map.set(k,[]);map.get(k).push(v);}
function usageCategory(note){
 if(["colloquial","informal","nonstandard","slang"].includes(note))return note;
 if(/^vulgar-\d+$/.test(note))return "vulgar";
 if(/^offensive-\d+$/.test(note))return "offensive";
 return "unclassified-source-note";
}
export function createSpecialLexicon(packs){
 const byForm=new Map(),folded=new Map(),targets=new Map(),usage=new Map();
 for(const {kind,data} of packs){
  if(kind==="targets"){for(const [id,v] of Object.entries(data))targets.set(id,v);continue;}
  if(kind==="specialist"){
   for(const [id,surface,variants,cats,relations] of data){
    const entry={id:"specialist:"+id,source:"specialist",sourceId:id,surface,variants,cats,relations};
    for(const f of new Set([surface,...variants].map(norm)))add(byForm,f,entry);
   }
  }else if(kind==="esdb"){
   for(const [surface,id,flag,pos,note] of data)add(byForm,norm(surface),{id:"esdb:"+id,source:"esdb",sourceId:id,surface,variants:[],rawPos:pos,flag,note});
  }else if(kind==="moby"){
   for(const surface of data)add(byForm,norm(surface),{id:"moby:"+surface,source:"moby",surface,variants:[]});
  }else if(kind==="usage"){
   for(const [surface,id,note,pos] of data)add(usage,norm(surface),{surface,source:"esdb",sourceId:id,note,category:usageCategory(note),rawPos:pos});
  }else throw Error("Unknown pack type");
 }
 for(const key of byForm.keys())add(folded,key.toLowerCase(),key);
 function decorate(r){
  const types=r.relations?[...new Set(r.relations.map(x=>x[0]))]:r.flag==="abbr"?["abbreviation-unspecified"]:r.flag==="abbr?"?["possible-abbreviation"]:["unclassified-short-form"];
  return {id:r.id,surface:r.surface,variants:[...r.variants],types,source:r.source,sourceId:r.sourceId??null,
   pos:(r.cats??[]).map(c=>POS[c]).filter(Boolean),rawPos:r.rawPos??r.cats??null,
   register:r.note?usageCategory(r.note):"unknown",domain:"unknown",
   // A narrow title-role design annotation from the prior design, not generalized to all nouns.
   syntacticRole:r.id==="specialist:E0002157"?"TITLE":null,
   syntacticRoleStatus:r.id==="specialist:E0002157"?"project-design-annotation":null,
   expansions:(r.relations??[]).map(([type,text,id])=>{const t=id?targets.get(id):null;return {text,relation:type==="abbreviation"?"abbreviation_of":"acronym_of",
    lexicalRef:id?{source:"specialist",id}:null,target:t?{surface:t[0],pos:t[1].map(c=>POS[c]).filter(Boolean),rawPos:[...t[1]],variants:[...t[2]]}:null,status:t?"source-linked":"source-text-only"};}),
   policy:{...policy}};
 }
 function lookup(surface,{caseFallback=false}={}){
  const q=norm(surface);const exact=byForm.get(q)??[];
  const keys=exact.length?[q]:caseFallback?(folded.get(q.toLowerCase())??[]):[];
  // Folded matches are explicitly ambiguous suggestions, never identity or automatic expansion.
  const records=keys.flatMap(k=>byForm.get(k)).filter((r,i,a)=>a.findIndex(x=>x.id===r.id)===i).map(decorate);
  return {query:q,match:exact.length?"exact":keys.length?"case-folded-suggestions":"none",matchedForms:keys,records,policy:{...policy},automaticExpansion:false};
 }
 function lookupUsage(surface,{mode="formal"}={}){
  if(!["formal","creative","palindrome","dictionary"].includes(mode))throw Error("Unknown usage profile");
  const rows=(usage.get(norm(surface))??[]).map(x=>({...x}));
  // Source labels apply to readings, not all homonyms. No fabricated standard label.
  const caution=rows.some(x=>["informal","colloquial","nonstandard","slang","vulgar","offensive"].includes(x.category));
  return {query:norm(surface),evidence:rows,status:rows.length?"source-labelled":"unknown",flags:[...new Set(rows.map(x=>x.category))],
   advisory:mode==="formal"&&caution?"check-register":mode==="dictionary"?"display-only":"none",
   grammarVerdict:null,candidateAdmission:"unchanged"};
 }
 // The target EUI provides exact source identity; other dictionary senses are possible
 // correspondences, never asserted equivalent unless separately aligned.
 function resolveExpansion(expansion,lex){
  if(!expansion?.text||!lex||typeof lex.get!=="function")return null;
  const record=lex.get(expansion.target?.surface??expansion.text);
  const exactSourceAnalyses=record?.analyses?.filter(a=>a.source==="specialist"&&a.eui===expansion.lexicalRef?.id)??[];
  const possibleWordNetAnalyses=record?.analyses?.filter(a=>a.source==="wordnet"&&a.pos?.some(x=>expansion.target?.pos?.includes(x)))??[];
  return {target:expansion.target,record:record??null,exactSourceAnalyses,possibleWordNetAnalyses,senseEquivalence:"unverified",automaticSubstitution:false};
 }
 // Read-only spelling enumeration for dictionary query, even when an exact match exists.
 function caseForms(surface){return [...(folded.get(norm(surface).toLowerCase())??[])];}
 // Only dotted forms need an additional index; dotless forms already have a case index.
 let dottedForms;
 function periodForms(surface){
  const k=norm(surface).replace(/\./g,"").toLowerCase();
  if(!k)return [];
  if(!dottedForms){
   dottedForms=new Map();
   for(const f of byForm.keys())if(f.includes("."))add(dottedForms,f.replace(/\./g,"").toLowerCase(),f);
  }
  return [...(folded.get(k)??[]),...(dottedForms.get(k)??[])];
 }
 return Object.freeze({lookup,lookupUsage,resolveExpansion,caseForms,periodForms,formCount:byForm.size,targetCount:targets.size,usageFormCount:usage.size});
}
