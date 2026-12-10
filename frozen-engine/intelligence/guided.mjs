// SPDX-License-Identifier: AGPL-3.0-only
import {supplement} from './attachment.mjs';
import {slotForm} from './slot-form.mjs';
import {extractInsertion} from './insertion.mjs';
import {stableId} from './contract.mjs';

const sentences=new Intl.Segmenter('en',{granularity:'sentence'});
const uniqueKeys=words=>[...new Set(words.filter(w=>typeof w==='string'&&
  /^[a-z]+(?:['’-][a-z]+)*$/i.test(w)).map(w=>w.toLowerCase()))];

async function checkedChannel(keys,source,studio,input,validRow,hint){
  if(!keys.length)return [];
  const checked=await studio.best(input,[],keys,Infinity);
  const eligible=new Map();
  for(const item of checked.candidates){
    const row=validRow(item.word,item.text,source);
    if(row)eligible.set(item.word.toLowerCase(),row);
  }
  const rows=keys.map(k=>eligible.get(k)).filter(Boolean);
  return hint?hint.prioritize(rows):rows;
}

// The local predictor sees the adjacent words on both sides. The generative
// proposal gets priority for discourse and for an explicit author direction.
export async function guidedWord({input,draft,brief,base,masked,direct,studio,lexicon,stages,validRow,warnings,preview}){
  const prediction=await masked;
  if(prediction.error)warnings.push({stage:'masked',message:prediction.error});
  const hint=slotForm(lexicon,draft.split('◇')[0]);
  const expand=keys=>hint?hint.expand(keys):keys;
  const maskKeys=expand(uniqueKeys((prediction.result??[]).map(([w])=>w)));
  const local=await checkedChannel(maskKeys,'masked',studio,input,validRow,hint);
  if(preview){
    const seen=new Set(local.map(row=>row.id));
    const attachment=brief?null:supplement(lexicon,draft);
    const shown=attachment?local.map((row,i)=>({row,score:attachment.inspect(row.value).adjustment-i}))
      .sort((a,b)=>b.score-a.score).map(item=>item.row):local;
    preview([...shown,...base.filter(row=>!seen.has(row.id))]);
  }
  const original=(await direct)??[];
  stages.rawProposals=original;
  const directKeys=expand(uniqueKeys(original.map(w=>extractInsertion(w,draft)??w.replace(/[.,!?;:]+$/u,''))));
  const contextual=await checkedChannel(directKeys,'context',studio,input,validRow,hint);
  if(hint)stages.slotForm=hint.evidence();
  const multiple=[...sentences.segment(draft.replace('◇','X'))].filter(s=>/[A-Za-z]/.test(s.segment)).length>1;
  const contextFirst=Boolean(brief)||multiple||process.env.LI_CONTEXT_FIRST==='1';
  const queues=contextFirst?[contextual,local]:[local,contextual];
  const ranked=new Map();
  stages.channels={context:directKeys,masked:maskKeys};
  stages.channelPriority=contextFirst?'context':'masked';
  stages.modelOffered=[...new Set([...directKeys,...maskKeys])].map(stableId);
  while(queues.some(q=>q.length)){
    for(const queue of queues){
      while(queue.length){
        const row=queue.shift();
        if(ranked.has(row.id))continue;
        const key=row.value.toLowerCase();
        const proposalRanks={};
        for(const [source,keys] of Object.entries(stages.channels)){
          const rank=keys.indexOf(key)+1;
          if(rank)proposalRanks[source]=rank;
        }
        ranked.set(row.id,{...row,source:Object.keys(proposalRanks).join('+'),proposalRanks});
        break;
      }
    }
  }
  stages.modelAdmitted=[...ranked.keys()];
  stages.modelShortlist=stages.modelAdmitted;
  for(const item of base)if(!ranked.has(item.id))ranked.set(item.id,item);
  return {rows:[...ranked.values()],maskedUsed:Boolean(prediction.result)};
}
