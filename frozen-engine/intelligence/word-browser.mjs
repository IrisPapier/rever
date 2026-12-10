// SPDX-License-Identifier: AGPL-3.0-only
import {compileInventoryCheck} from '../src/engine/constraints/index.mjs';
import {wordConstraints,InputError} from '../src/product/studio.mjs';
import {fields,stableId} from './contract.mjs';
import {hasSound} from './sound-search.mjs';

const names=new Set(['name','person','name?','place']);
const abbreviation=row=>row.rawPos==='abbr'||row.posClass?.startsWith('abbr');
const key=s=>s.normalize('NFC').toLowerCase();
const compare=(a,b)=>a<b?-1:a>b?1:0;
const ordinary=w=>w===w.toLowerCase()&&!/['’]s$/iu.test(w);
export function wordRecord(lexicon,surface){
  const raw=lexicon.wordConstraintRecord(surface);
  const analyses=raw.analyses.filter(r=>r.surface===surface).map(r=>names.has(r.posClass)?
    {...r,pos:r.pos.map(p=>p==='NOUN'?'PROPN':p)}:r);
  return {...raw,analyses};
}

export function spellingForTag(lexicon,word,tag){
  const core=lexicon.searchRecord(key(word))?.surface;
  if(!core||!tag)return core;
  const records=lexicon.wordConstraintRecord(core).analyses;
  const forms=new Set([word,core,...records.map(r=>r.surface)]);
  for(const surface of forms){
    if(key(surface)!==key(word))continue;
    if(wordRecord(lexicon,surface).analyses.some(r=>r.status==='source-attested'&&r.pos.includes(tag)))return surface;
  }
}

export function summarize(lexicon,word,tag){
  const records=wordRecord(lexicon,word).analyses;
  const analyses=records.filter(a=>a.status==='source-attested');
  return {lookup:word,zipf:lexicon.frequency(word),possessiveSpelling:/['’]s$/iu.test(word),
    case:word===word.toLowerCase()?'lower':word===word.toUpperCase()?'upper':'mixed',
    explicitName:analyses.some(r=>names.has(r.posClass)),abbreviation:analyses.some(abbreviation),
    pos:[...new Set(analyses.flatMap(a=>a.pos))],
    uncertain:records.filter(a=>a.status!=='source-attested').map(a=>({source:a.source,status:a.status,rawPos:a.rawPos})),
    evidence:analyses.filter(a=>!tag||a.pos.includes(tag)).map(a=>({source:a.source,surface:a.surface,
      lemma:a.lemma,pos:a.pos,sourceClass:a.posClass,record:a.wordId??a.eui}))};
}

export function browseSettings(request){
  fields(request,['sort','offset','size','scope']);
  const {sort='frequency',offset=0,size=20,scope='all'}=request;
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(size)||size<1||size>100||
    !['frequency','alphabetical'].includes(sort)||!['all','ordinary'].includes(scope))throw new InputError('browse settings');
  return {sort,offset,size,scope};
}

// One page index per immutable lexicon. Retain only verified spellings,
// never a draft, definition, pronunciation override or document constraint.
const previousPage=new WeakMap();

// Match all distinct attested spellings within core lookup keys. Secondary
// analyses must describe the spelling actually displayed to the writer.
export async function browseWords({lexicon,sounds,wf,c,validRow,settings,trace}){
  const {sort,scope,offset,size}=settings;
  const tag=wf.pos?.trim();
  const rules=wordConstraints(wf);
  let written,accept;
  try{
    written=compileInventoryCheck(rules.filter(r=>r.kind!=='pos'));
    accept=compileInventoryCheck(rules);
  }catch{throw new InputError('invalid word filter')}
  const sound=hasSound(wf);
  const reuse=!sound&&!Object.keys(c).length;
  const signature=reuse?JSON.stringify([scope,sort,Object.entries(wf).sort(([a],[b])=>compare(a,b))]):null;
  const cached=reuse&&previousPage.get(lexicon);
  const hit=cached&&cached.signature===signature;
  const withProof=Object.keys(c).some(k=>k!=='pronunciations')||sound;
  await lexicon.prepare(['core','esdb','specialist','wordfreq']);
  const pool=sound?await sounds.candidates(wf):null;
  const prefix=wf.prefix?.trim();
  const list=pool?.keys??(prefix?lexicon.prefixKeys(prefix):lexicon.candidateKeys());
  const matches=[];
  const stats={visited:0,unattestedPOS:0,wrongPOS:0,excludedByScope:0,scope,order:sort,cap:null};
  if(!hit)for(const k of list){
    stats.visited++;
    const core=lexicon.searchRecord(k)?.surface;
    if(!core||!written(core))continue;
    const all=lexicon.wordConstraintRecord(k).analyses;
    const surfaces=new Set([core,...all.map(r=>r.surface)]);
    for(const value of surfaces){
      if(!value||key(value)!==k||!written(value))continue;
      const readings=all.filter(r=>r.surface===value);
      if(scope==='ordinary'&&(!ordinary(value)||readings.length&&readings.every(r=>names.has(r.posClass)||abbreviation(r)))){
        stats.excludedByScope++;continue;
      }
      if(tag&&!accept(value,s=>wordRecord(lexicon,s))){
        if(!readings.length||readings.some(r=>!r.pos.length||r.status!=='source-attested'))stats.unattestedPOS++;
        else stats.wrongPOS++;
        continue;
      }
      if(withProof&&!validRow(value,value,'word-browser',false))continue;
      matches.push({value,k,frequency:lexicon.frequency(value)??-1});
    }
  }
  matches.sort((a,b)=>(sort==='frequency'?b.frequency-a.frequency:0)||compare(a.k,b.k)||compare(a.value,b.value));
  const spellings=hit?cached.spellings:matches.map(x=>x.value);
  if(hit)Object.assign(stats,{...cached.stats,visited:0,fromPageIndex:true});
  else if(reuse)previousPage.set(lexicon,{signature,spellings,stats:{...stats}});
  const rows=spellings.slice(offset,offset+size).map(value=>{
    const row=validRow(value,value,'word-browser',false);
    if(!row)throw Error('inconsistent inventory verification');
    return {...row,wordEntry:summarize(lexicon,value,tag)};
  });
  const total=spellings.length;
  if(trace)stats.pageIDs=rows.map(r=>stableId(r.value));
  return {rows,stats,state:pool?.state,page:{...settings,total,totalKnown:pool?.state!=='unverified',
    next:offset+size<total?offset+size:null,previous:offset?Math.max(0,offset-size):null}};
}
