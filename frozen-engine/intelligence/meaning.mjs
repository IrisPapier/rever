// SPDX-License-Identifier: AGPL-3.0-only
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {modelWorker} from './worker.mjs';
import {spellingForTag,wordRecord} from './word-browser.mjs';
import {inventoryFilter} from './inventory.mjs';
import {hasSound} from './sound-search.mjs';
const local=p=>fileURLToPath(new URL(p,import.meta.url));
export function openMeaning(){
  const weights=process.env.LI_MEANING_INDEX??local('../.runs/meaning-index/verified');
  const bundled=process.env.LI_ORT_PYTHON??local('../.runs/noon-ort/bin/python');
  return modelWorker({id:'Xenova/all-MiniLM-L6-v2',rev:'751bff37182d3f1213fa05d7196b954e230abad9',profile:'cpu-int8',
    script:'./meaning-worker.py',weights,python:existsSync(bundled)?bundled:'python3',disabled:!existsSync(weights+'/index.json')});
}
export async function meaningCandidates({q,wf,worker,lexicon,sounds,docAllowed,wordCheck,validRow,stages,warnings}){
  await lexicon.load('core');
  let allowed=null;
  if(hasSound(wf)){
    const pool=await sounds.candidates(wf);
    if(pool.state==='unverified')return {rows:[],state:'unverified'};
    allowed=pool.keys;
  }else if(wf.prefix){
    allowed=[...lexicon.prefixKeys(wf.prefix.trim())];
  }
  if(allowed||Object.keys(wf).length||docAllowed){
    const accept=await inventoryFilter(lexicon,wf,word=>wordRecord(lexicon,word));
    const verified=[];
    for(const key of allowed??lexicon.candidateKeys()){
      const w=spellingForTag(lexicon,key,wf.pos?.trim());
      if(w&&accept(w)&&(!hasSound(wf)||sounds.inspect(w,wf).state==='pass')&&(!docAllowed||docAllowed(w)))verified.push(key);
    }
    allowed=verified;
  }
  let info;
  try{
    [info]=await worker.ask('retrieve',{meaning:q.meaning,mode:q.mode??'hybrid',phrase:q.studio==='phrase',pos:wf.pos?.trim(),allowed});
  }catch(e){warnings.push({stage:'meaning',message:e.message});return {rows:[],state:'fallback'}}
  const {rows:records,...stats}=info;
  if(stats.degraded)warnings.push({stage:'meaning',message:'semantic encoder unavailable; showing lexical matches'});
  stages.meaning=stats;
  const rows=[],seen=new Set();
  for(const record of records){
    for(const surface of record.members){
      const key=surface.toLowerCase();
      if(seen.has(key))continue;
      const value=q.studio==='phrase'?surface:spellingForTag(lexicon,surface,wf.pos?.trim());
      if(!value)continue;
      if((await wordCheck(value,wf)).state!=='pass')continue;
      const row=validRow(value,value,'wordnet-gloss:'+stats.mode);
      if(!row)continue;
      seen.add(key);
      const {members,...sense}=record;
      rows.push({...row,sense});
    }
  }
  return {rows,state:stats.degraded?'fallback':null,used:stats.mode==='combined'};
}
