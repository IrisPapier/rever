// SPDX-License-Identifier: AGPL-3.0-only
// Additive profile; existing B5 API remains frozen. Default does not load specialist archive.
const norm=s=>s.normalize("NFC").replace(/[‘’ʼ]/gu,"'").replace(/[‐‑‒–—]/gu,"-").trim().replace(/\s+/gu," ");
const policy=Object.freeze({dictionary:true,candidateAdmission:"no-new-admission",semanticUse:"evidence-only",phoneticUse:"existing-resolver-only"});
export function createAbbreviationProfile(base,rows=[],profile="general"){
 const byForm=new Map(),fold=new Map();
 for(const [qid,surface,label,sitelinks] of rows){
  const k=norm(surface),id="wikidata:"+qid+":"+surface;
  if(!byForm.has(k))byForm.set(k,[]);
  const rec={id,surface,variants:[],types:["acronym_or_initialism"],source:"wikidata",sourceId:qid,pos:[],rawPos:null,register:"unknown",domain:"unknown",syntacticRole:null,syntacticRoleStatus:null,
   expansions:[{text:label,relation:"short_name_of_entity",lexicalRef:null,entityRef:{source:"wikidata",id:qid,property:"P1813"},target:null,status:"source-linked-entity-label",sitelinks}],
   policy:{...policy}};
  byForm.get(k).push(rec);
 }
 for(const key of byForm.keys()){
  const k=key.toLowerCase();if(!fold.has(k))fold.set(k,[]);fold.get(k).push(key);
 }
 function lookup(surface,{caseFallback=false}={}){
  const q=norm(surface),b=base.lookup(q),w=byForm.get(q)??[];
  if(b.match==="exact"||w.length)return {query:q,match:"exact",matchedForms:[q],records:[...b.records,...structuredClone(w)],policy:{...policy},automaticExpansion:false,profile};
  if(!caseFallback)return {...b,profile};
  const bf=base.lookup(q,{caseFallback:true}),keys=fold.get(q.toLowerCase())??[];
  const forms=[...new Set([...bf.matchedForms,...keys])];
  return {query:q,match:forms.length?"case-folded-suggestions":"none",matchedForms:forms,records:[...bf.records,...structuredClone(keys.flatMap(k=>byForm.get(k)))],policy:{...policy},automaticExpansion:false,profile};
 }
 // Public Dictionary query: exact first, then every case variant; identity lookup is unchanged.
 // Match groups retain actual matched forms and original source IDs, even if a record
 // legitimately appears in multiple source-attested forms. Never collapse case identities.
 function query(surface){
  const q=norm(surface),forms=[...new Set([...(base.caseForms(q)??[]),...(fold.get(q.toLowerCase())??[])])];
  forms.sort((a,b)=>a===q?-1:b===q?1:a<b?-1:a>b?1:0);
  const groups=forms.map(form=>({matchedForm:form,match:form===q?"exact":"case-folded-suggestions",records:lookup(form).records}));
  const records=groups.flatMap(g=>g.records.map(r=>({...r,matchedForm:g.matchedForm,matchKind:g.match})));
  const exact=groups.length>0&&groups[0].matchedForm===q;
  return {query:q,match:exact?"exact":groups.length?"case-folded-suggestions":"none",matchedForms:forms,groups,records,
   exactFound:exact,caseAlternatives:forms.some(f=>f!==q),policy:{...policy},automaticExpansion:false,profile};
 }
 // Dictionary-only orthographic suggestions. Legacy query() and strict lookup() stay frozen.
 // Do not strip punctuation other than ASCII periods or relax case unless requested.
 const undot=s=>s.replace(/\./g,"");
 const kinds=["exact","case-folded-suggestions","period-folded-suggestions","case-and-period-folded-suggestions"];
 let dottedForms;
 function dictionaryQuery(surface,{caseSensitive=false,periodSensitive=false}={}){
  const q=norm(surface);
  const candidates=new Set([q,...base.caseForms(q),...(fold.get(q.toLowerCase())??[])]);
  if(!periodSensitive&&undot(q)){
   if(!dottedForms){
    dottedForms=new Map();
    for(const f of byForm.keys())if(f.includes(".")){
     const k=undot(f).toLowerCase();
     if(!dottedForms.has(k))dottedForms.set(k,[]);
     dottedForms.get(k).push(f);
    }
   }
   const k=undot(q).toLowerCase();
   for(const f of [...base.periodForms(q),...(fold.get(k)??[]),...(dottedForms.get(k)??[])])candidates.add(f);
  }
  function tier(f){
   if(f===q)return 0;
   if(!caseSensitive&&f.toLowerCase()===q.toLowerCase())return 1;
   if(!periodSensitive&&undot(q)&&undot(f)===undot(q))return 2;
   if(!caseSensitive&&!periodSensitive&&undot(q)&&undot(f).toLowerCase()===undot(q).toLowerCase())return 3;
   return -1;
  }
  const groups=[...candidates].map(f=>[f,tier(f)]).filter(([,t])=>t>=0)
   .sort(([a,t],[b,u])=>t-u||(a<b?-1:a>b?1:0))
   .map(([f,t])=>({matchedForm:f,match:kinds[t],records:lookup(f).records})).filter(g=>g.records.length);
  const records=groups.flatMap(g=>g.records.map(r=>({...r,matchedForm:g.matchedForm,matchKind:g.match})));
  const forms=groups.map(g=>g.matchedForm);
  return {query:q,match:groups[0]?.match??"none",matchedForms:forms,groups,records,exactFound:groups[0]?.match==="exact",
   caseAlternatives:groups.some(g=>[kinds[1],kinds[3]].includes(g.match)),
   periodAlternatives:groups.some(g=>[kinds[2],kinds[3]].includes(g.match)),
   caseSensitive,periodSensitive,policy:{...policy},automaticExpansion:false,profile};
 }
 function resolveExpansion(expansion,lex){
  if(expansion?.entityRef?.source==="wikidata"){
   const data=base.resolveExpansion(expansion,lex);
   // The entity link remains useful even if main lexical lookup has no entry.
   return {...data,entityRef:{...expansion.entityRef},senseEquivalence:"unverified",automaticSubstitution:false};
  }
  return base.resolveExpansion(expansion,lex);
 }
 return Object.freeze({lookup,query,dictionaryQuery,lookupUsage:base.lookupUsage,resolveExpansion,profile,
  baseFormCount:base.formCount,wikidataFormCount:byForm.size,targetCount:base.targetCount,usageFormCount:base.usageFormCount});
}
