// SPDX-License-Identifier: AGPL-3.0-only
// The passage may contain several instances of the same word. Only the
// author's exact UTF-16 selection is marked in the model input.
export async function senseChoice({text,start,end,readings,meaning,model}){
  const word=text.slice(start,end);
  const passage=text.slice(0,start)+'⟦'+word+'⟧'+text.slice(end);
  const context=text.slice(Math.max(0,start-400),start)+word+text.slice(end,end+400);
  let options=readings;
  let retrieval={method:'inventory',examined:readings.length};
  const size=16;
  if(readings.length>size){
    try{
      const scores=await meaning.ask('compare',{brief:context,options:readings.map(s=>s.reading)});
      if(scores.length!==readings.length||!scores.every(Number.isFinite))throw Error('sense score alignment');
      options=readings.map((s,i)=>({s,score:scores[i]})).sort((a,b)=>b.score-a.score).map(item=>item.s);
      retrieval={method:'definition-similarity',examined:readings.length,encoder:meaning.state()};
    }catch(e){
      retrieval={method:'inventory-order',examined:size,warning:e.message};
    }
  }
  const choices=options.slice(0,size);
  const details={compared:choices.length,comparedSenseIds:choices.map(s=>s.senseId),retrieval};
  const definitions=choices.map((s,i)=>String.fromCharCode(65+i)+'. '+s.pos.join('/')+' — '+s.reading.slice(0,280));
  try{
    const [n]=await model.ask('sense_choice',{passage,definitions});
    if(!Number.isInteger(n)||n<0||n>choices.length)throw Error('invalid sense index');
    if(n===0)return {...details,state:'ambiguous'};
    const preferred=choices[n-1];
    return {...details,state:'tentative',preferredSenseId:preferred.senseId,
      readings:[preferred,...readings.filter(s=>s!==preferred)]};
  }catch(error){
    return {...details,state:'fallback',reason:error.message};
  }
}

// Infer a compact query without showing the model the sense list. Its wording
// is used only as a retrieval key. Only attested definitions reach the reader.
export async function glossMatch({text,start,end,readings,meaning,model}){
  const passage=text.slice(0,start)+'⟦'+text.slice(start,end)+'⟧'+text.slice(end);
  const [query]=await model.ask('gloss',{passage});
  if(!query||query.unknown)return {state:'ambiguous',compared:0,comparedSenseIds:[]};
  const scores=await meaning.ask('compare',{brief:query.gloss,options:readings.map(s=>s.reading)});
  if(scores.length!==readings.length||!scores.every(Number.isFinite))throw Error('gloss score alignment');
  const sorted=readings.map((s,i)=>({s,similarity:scores[i],fits:s.pos.includes(query.pos)}))
    .sort((a,b)=>Number(b.fits)-Number(a.fits)||b.similarity-a.similarity);
  const ranked=sorted.map(x=>x.s);
  const evidence={method:'contextual-gloss',encoder:meaning.state(),suggestedPos:query.pos,
    options:sorted.map(x=>({senseId:x.s.senseId,similarity:x.similarity,posMatch:x.fits}))};
  const ambiguous=!sorted[0].fits||sorted[0].similarity<0.25||
    (sorted[1].fits&&sorted[0].similarity-sorted[1].similarity<0.04);
  return {state:ambiguous?'ambiguous':'tentative',retrieval:evidence,compared:readings.length,
    comparedSenseIds:ranked.map(s=>s.senseId),readings:ranked,preferredSenseId:ambiguous?null:ranked[0].senseId};
}

// Give the reader alternatives, highlighting one only if two different tasks
// agree. Both share a model, so agreement is not an independent confidence score.
export async function senseAlternatives(input){
  const gloss=await glossMatch(input);
  if(!gloss.retrieval)return gloss;
  const narrowed=await senseChoice(input);
  const first=gloss.readings[0];
  const agreed=first.senseId===narrowed.preferredSenseId&&gloss.retrieval.options[0].posMatch;
  const focus=gloss.readings.slice(0,3);
  return {...gloss,state:narrowed.state==='fallback'?'fallback':agreed?'tentative':'ambiguous',
    preferredSenseId:agreed?first.senseId:null,alternativeSenseIds:focus.map(r=>r.senseId),
    decision:{method:'same-model-agreement',directState:narrowed.state,
      directSenseId:narrowed.preferredSenseId??null,directOptions:narrowed.comparedSenseIds},
    ...(narrowed.reason?{reason:narrowed.reason}:{})};
}
