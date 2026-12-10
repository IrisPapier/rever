// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';
import {applyCase} from './joint-proof.mjs';
const tokens=x=>wordsOf(x.toLowerCase());
// Align a phrase to the fixed islands in the author's draft. A slot may
// consume multiple tokens but never text from an adjacent fixed island.
export function* align(parts,value){
  const words=wordsOf(value);
  // Grammar proposals are ASCII words with optional clause punctuation.
  // Keep punctuation inside edits, never reinterpret a fixed separator.
  const marks=[...value.matchAll(/[A-Za-z]+([?,]?)/g)].map(m=>m[1]);
  const islands=parts.map(tokens);
  function* walk(index,start,picks){
    const island=islands[index];
    if(!island.every((w,j)=>words[start+j]?.toLowerCase()===w))return;
    const after=start+island.length;
    if(index===parts.length-1){
      if(after===words.length)yield picks;
      return;
    }
    for(let end=after+1;end<=words.length-(parts.length-index-2);end++){
      const edge=parts[index+1].trimStart();
      const mark=marks[end-1];
      if(mark&&/^[.,!?;:]/.test(edge)&&!edge.startsWith(mark))continue;
      const insert=words.slice(after,end).map((w,j)=>{
        const at=after+j;
        return w+(at===end-1&&/^[.,!?;:]/.test(edge)?'':marks[at]??'');
      }).join(' ');
      yield* walk(index+1,end,[...picks,insert]);
    }
  }
  yield* walk(0,0,[]);
}
export function projectClauses(text,c,proposals,validRow){
  const parts=text.split('◇'),spots=[...text.matchAll(/◇/g)].map(x=>x.index);
  const found=new Map();
  for(const option of proposals){
    for(const gaps of align(parts,option.value)){
      const inserts=applyCase(gaps,parts,c.positions);
      const completed=inserts.reduce((s,v,i)=>s+v+parts[i+1],parts[0]);
      if(found.has(completed))continue;
      const row=validRow(gaps.length===1?inserts[0]:completed,completed,'clause-projection',false);
      if(!row)continue;
      if(spots.length>1)row.edits=spots.map((at,i)=>({span:[at,at+1],spanUnit:'UTF-16 [start,end)',insertText:inserts[i]}));
      row.mirrorEvidence={grammar:option.pattern,reading:'structural draft'};
      found.set(completed,row);
      if(found.size===36)return [...found.values()];
    }
  }
  return [...found.values()];
}
