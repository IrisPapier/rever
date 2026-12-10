// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';
const key=v=>wordsOf(v.toLowerCase()).join(' ');
const marks=v=>v.replace(/[.!?]+$/,'').replace(/[a-z]/gi,'').replace(/\s+/g,'');
// Only unconstrained *positions* in whole-piece proposals may be revoiced.
// A real insert, a fixed island or an excluded word sequence is never edited.
export async function voiceLines(rows,q,ask,validate,stages,theme){
  const byWords=new Map();
  const omit=new Set((q.explore?.exclude??[]).map(key));
  for(const row of rows){
    const v=row.completed,k=key(v);
    if(!/^[a-z ,!?.:;-]{3,90}$/i.test(v)||!k.includes(' ')||omit.has(k)||byWords.has(k))continue;
    byWords.set(k,row);
    if(byWords.size===16)break;
  }
  if(!byWords.size)return;
  const options=[...byWords.values()].map(r=>r.completed);
  const replies=await ask('studio/voice_lines',{theme,options});
  const log=stages.voicing={options,outputs:[],applied:0};
  if(!Array.isArray(replies))return;
  for(const v of replies){
    if(typeof v!=='string')continue;
    const row=byWords.get(key(v));
    const record={value:v,accepted:false};
    log.outputs.push(record);
    if(!row||!/^([a-z]+(?:[,;:!?\.]? | — ))+[a-z]+[!?.]?$/i.test(v)||marks(v)===marks(row.completed))continue;
    // Retain the same words, including every single letter and word boundary.
    const valid=validate(v,v,'model-punctuation',false);
    if(!valid||valid.proof?.state!=='pass')continue;
    const original=row.completed;
    Object.assign(row,valid);
    row.mirrorEvidence.voicing={original,source:'model punctuation'};
    row.mirrorEvidence.prior+=.4;
    byWords.delete(key(v));
    log.applied++;record.accepted=true;
  }
}
