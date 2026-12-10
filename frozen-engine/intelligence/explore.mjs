// SPDX-License-Identifier: AGPL-3.0-only
import {fields} from './contract.mjs';
import {InputError} from '../src/product/studio.mjs';

const lenses={
  slogan:['Build a two-part contrast anchored in a tangible benefit.','Lead with a concrete everyday image. Let the closing words turn the image.','Play with sound and a surprising, concise question.','Address the audience as a neighbor. Make one vivid promise supported by the brief.'],
  verse:['Give the scene a voice through a small moving detail.','Find a different vantage point. Use sound and touch.','Move from an unexpected opening image to a quiet ending.','Follow a single object through the scene and use precise verbs.'],
  creative:['Use a different concrete detail with a precise verb or noun.','Find an unexpected but intelligible expression.','Prefer a spare, idiomatic turn of phrase.','Vary the rhythm and the sensory detail.'],
  phrase:['Offer another familiar idiom or natural collocation for exactly the same sense.','Find a concise plain-English paraphrase.','Use an alternative construction preserving the intended meaning.','Consider a different register without changing the facts.']
};
const folded=v=>v.normalize('NFC').trim().toLowerCase().replace(/\s+/gu,' ').replace(/[.!?]+$/u,'');
export function exploration(q,kind,mode,filling){
  if(q.explore===undefined)return null;
  fields(q.explore,['batch','exclude']);
  const {batch,exclude=[]}=q.explore;
  if(!['creative','phrase','slogan','poetry','acrostic','palindrome'].includes(kind)||
     !Number.isSafeInteger(batch)||batch<1||batch>10000||!Array.isArray(exclude)||exclude.length>100||
     exclude.some(s=>typeof s!=='string'||s.length>8000)||exclude.join('').length>32000)
    throw new InputError('explore needs a creative studio, batch 1–10000 and at most 100 prior outputs');
  if(kind!=='palindrome'&&(!['hybrid','context'].includes(mode)||kind==='phrase'&&!q.meaning&&!filling))
    throw new InputError('explore requires a generation task');
  const list=lenses[kind]??lenses.verse;
  const lens=kind==='palindrome'?'Continue verified mirror branches':list[(batch-1)%list.length];
  const prior=exclude.slice(-5).map(v=>v.slice(0,100));
  const omit=new Set(exclude.map(folded));
  return {batch,lens,prior,omit,seen:row=>omit.has(folded(row.value)),
    instruction:lens+' Preserve the author’s direction and all constraints.'+(prior.length?' Avoid repeating these earlier options '+JSON.stringify(prior):'')};
}

export async function verseDirection(rows,q,ask,stages){
  const head=rows.slice(0,12);
  if(!head.length)return rows;
  const options=head.map(r=>JSON.stringify({direction:q.brief,text:r.completed}));
  if(options.some(x=>Buffer.byteLength(x)>400)){
    stages.verseDirection={status:'skipped',reason:'review context limit'};return rows;
  }
  const values=await ask('editorial',{task:'verse_direction',options});
  if(values?.length!==head.length||!values.every(Number.isFinite)){
    stages.verseDirection={status:'unavailable'};return rows;
  }
  const rated=head.map((row,i)=>({...row,directionEvidence:{originalRank:i+1,margin:values[i],
    order:Math.tanh(values[i]/12)+0.45/Math.sqrt(i+1)}}));
  rated.sort((a,b)=>b.directionEvidence.order-a.directionEvidence.order);
  stages.verseDirection={status:'reviewed',reviewed:rated.length,scope:'local model judgement of direction in completed poem'};
  return [...rated,...rows.slice(head.length)];
}
