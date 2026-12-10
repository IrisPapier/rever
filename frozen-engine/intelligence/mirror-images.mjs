// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';
const generic=new Set('that this which have make write must contains containing only brief theme about words please line short longer compose using under exactly an english reads same backwards forward backward story required also both need use letter letters want poetic across include given phrase sentence include'.split(' '));
export function subjectWords(preferences,c){
  const excluded=new Set((c.requiredWords??[]).map(w=>w.toLowerCase()));
  return [...new Set([...preferences.explicit,...preferences.inferred])].filter(w=>!generic.has(w)&&!excluded.has(w)).slice(0,6);
}
export async function imageSearch({preferences,c,ask,meaning,validate,rows,search,reversible,lexicon,trace,warnings,offset}){
  const subjects=subjectWords(preferences,c);
  const required=c.requiredWords??[];
  if(!subjects.length||required.length>2)return;
  const stats=trace.images={subjects,proposed:[],admitted:0,compared:0};
  const vocabulary=reversible.filter(w=>w.length>=3&&w.length<=10).slice(0,190);
  const ideas=await ask('studio/mirror_images',{subject:subjects.join(' '),vocabulary});
  if(!Array.isArray(ideas))return;
  const keys=new Set(rows.map(r=>wordsOf(r.completed.toLowerCase()).join(' ')));
  const roots=[...new Set([...subjects.slice(0,2),...ideas])].filter(w=>typeof w==='string'&&/^[a-z]{3,12}$/.test(w)&&lexicon.searchRecord(w)).slice(0,7);
  const extras=[];
  for(const word of roots){
    // Keep the theme soft. Each candidate still faces the original proof.
    const found=search(word,{more:'bound',required:[...required,word],budget:46000,limit:32,offset});
    const base=search(word,{more:'nested',budget:42000,limit:24,offset});
    const record={word,visits:found.visits+base.visits,accepted:0};
    stats.proposed.push(record);
    for(const entry of [...found.rows,...base.rows]){
      const k=wordsOf(entry.value.toLowerCase()).join(' ');
      if(keys.has(k))continue;
      const row=validate(entry.value,entry.value,'thematic-mirror',false);
      if(!row)continue;
      keys.add(k);
      extras.push({...row,mirrorEvidence:{image:word,grammar:entry.pattern,reading:'structural draft'}});
      if(++record.accepted===6)break;
    }
  }
  stats.admitted=extras.length;
  const pool=[...extras,...rows.slice(0,52)];
  if(!pool.length)return;
  let scores;
  try{scores=await meaning.ask('compare',{brief:subjects.join(' '),options:pool.map(r=>r.completed)})}
  catch(err){warnings.push({stage:'mirror-images',message:err.message});return}
  if(scores?.length!==pool.length||!scores.every(Number.isFinite))return;
  stats.compared=pool.length;
  for(const [i,row] of pool.entries())row.mirrorEvidence.themeCosine=scores[i];
  extras.sort((a,b)=>b.mirrorEvidence.themeCosine-a.mirrorEvidence.themeCosine);
  rows.splice(3,0,...extras);
  if(extras.length)delete trace.structuralFallback;
}
