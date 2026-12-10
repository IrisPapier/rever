// SPDX-License-Identifier: AGPL-3.0-only
import {compileInventoryCheck} from '../src/engine/constraints/index.mjs';
import {wordConstraints,InputError} from '../src/product/studio.mjs';
import {hasSound} from './sound-search.mjs';
import {stableId} from './contract.mjs';

export async function inventoryFilter(lexicon,wf,record=lexicon.wordConstraintRecord){
  const rules=wordConstraints(wf);
  let accept;
  try{accept=compileInventoryCheck(rules)}
  catch{throw new InputError('invalid word filter')}
  await lexicon.prepare(wf.pos?.trim()?['core','esdb','specialist']:['core']);
  return word=>accept(word,record);
}

export async function findEligibleWords({lexicon,sounds,wf,c,validRow,trace}){
  const acoustic=hasSound(wf);
  const hasDocumentRule=Object.keys(c).some(key=>key!=='pronunciations'&&c[key]!==false&&c[key]?.length!==0);
  if(!wordConstraints(wf).length&&!acoustic&&!hasDocumentRule)throw new InputError('filterRequired');
  const allowed=await inventoryFilter(lexicon,wf);
  const prefix=wf.prefix?.trim();
  const pool=acoustic?await sounds.candidates(wf):null;
  const order=acoustic?'word frequency':'core index';
  const keys=pool?.keys??(prefix?lexicon.prefixKeys(prefix):lexicon.candidateKeys());
  const rows=[];
  const stats={order,visited:0,writtenPass:0,phoneticPass:0,overflow:false,cap:150};
  // Evidence for rejected surfaces can be very large for unconstrained
  // inventories. Count these stages, retain only the verified candidate rows.
  for(const key of keys){
    stats.visited++;
    const word=lexicon.searchRecord(key)?.surface;
    if(!word||!allowed(word))continue;
    stats.writtenPass++;
    if(acoustic&&sounds.inspect(word,wf).state!=='pass')continue;
    stats.phoneticPass++;
    const row=validRow(word,word,acoustic?'core+cmudict':'word-search',false);
    if(!row)continue;
    if(!acoustic&&rows.length===stats.cap){stats.overflow=true;break}
    rows.push(row);
  }
  if(acoustic)stats.cap=null;
  if(trace)stats.verified=rows.map(row=>stableId(row.value));
  return {rows,stats,state:pool?.state};
}
