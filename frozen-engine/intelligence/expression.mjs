// SPDX-License-Identifier: AGPL-3.0-only
import {spellingForTag} from './word-browser.mjs';
import {stableId,wordsOf} from './contract.mjs';

const key=value=>value.normalize('NFC').toLowerCase().trim();
const surface=/^[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*(?: [\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*){0,6}$/u;
const validScores=(values,n)=>values?.length===n&&values.every(Number.isFinite);

export async function findExpression({q,wf,c,rows,ask,lexicon,wordCheck,validRow,stages,explore,meaning}){
  const phrase=q.studio==='phrase';
  const retrieved=new Map(rows.map(row=>[key(row.value),row]));
  const proposals=await ask('studio/reverse_lookup',{description:q.meaning,phrase,filters:wf,constraints:c,...(explore?{alternatives:explore.instruction}:{})});
  if(!proposals)return rows;
  if(phrase&&process.env.LI_PARAPHRASE!=='0'){
    const extra=await ask('studio/paraphrases',{description:q.meaning});
    stages.paraphrases=extra;
    if(extra)proposals.push(...extra);
  }
  stages.rawProposals=proposals;
  stages.modelOffered=proposals.map(stableId);
  const generated=new Map();
  const rejected=[];
  // Headword overlap lets a concise dictionary action compete with an
  // inflected or expanded paraphrase without manufacturing a dictionary sense.
  const independentTerm=phrase?key(proposals[0]??'').replace(/^to /,''):null;
  const variants=phrase?proposals.flatMap(raw=>[raw.replace(/^to /i,''),raw]):proposals;
  for(const raw of variants){
    let value=raw.trim().replace(/[.!?]+$/u,'').replace(/\s+/gu,' ');
    if(phrase&&key(value)===key(q.meaning).replace(/[.!?]+$/u,'')){rejected.push({raw,reason:'repeated query'});continue}
    const count=wordsOf(value).length;
    if(!surface.test(value)||value.length>110||(phrase?count<2:count!==1)){
      rejected.push({raw,reason:'format'});continue;
    }
    if(!phrase){
      const record=lexicon.searchRecord(key(value));
      if(!record){rejected.push({raw,reason:'outside core'});continue}
      value=spellingForTag(lexicon,value,wf.pos?.trim());
      if(!value){rejected.push({raw,reason:'no attested spelling for requested part of speech'});continue}
    }
    if((await wordCheck(value,wf)).state!=='pass'){
      rejected.push({raw,reason:'word filter'});continue;
    }
    const row=retrieved.get(key(value))??validRow(value,value,phrase?'generated-expression':'core-model-proposal');
    if(row)generated.set(key(value),row);
  }
  stages.expressionRejected=rejected;
  stages.modelAdmitted=[...generated.values()].map(row=>row.id);
  const pool=new Map(generated);
  for(const row of rows.slice(0,24))pool.set(key(row.value),row);
  const head=[...pool.values()];
  if(!head.length)return rows;
  const options=head.map(row=>JSON.stringify({description:q.meaning,expression:row.value}));
  const scores=await ask('editorial',{task:'denotation',options});
  if(!validScores(scores,head.length))return rows;
  let affinity;
  if(phrase&&stages.retrieval?.used){
    try{affinity=await meaning.ask('compare',{brief:q.meaning,options:head.map(row=>row.value)})}
    catch(e){stages.affinityError=e.message}
  }
  const ranked=head.map((row,i)=>{
    const fromModel=generated.has(key(row.value));
    const modelRank=fromModel?i+1:null;
    const dictionaryRank=row.sense?rows.indexOf(row)+1:null;
    let preference=scores[i]+(fromModel?7/Math.sqrt(modelRank):0)+(dictionaryRank?3/Math.sqrt(dictionaryRank):0);
    const similarity=validScores(affinity,head.length)?affinity[i]:null;
    if(phrase){
      const name=key(row.value);
      const tokens=wordsOf(name);
      const corroborated=row.sense&&proposals.some(p=>(' '+key(p)+' ').includes(' '+name+' '));
      const concise=tokens.length<=3;
      preference=14*Math.tanh(scores[i]/12)+(fromModel?5/Math.sqrt(modelRank):0)
        +(dictionaryRank?5/Math.sqrt(dictionaryRank):0)+(corroborated?5:0)
        +(name===independentTerm?1.5:0)+(concise?1:0)+5*(similarity??0);
      if(!row.sense&&/\b(?:into|onto|toward|towards|the|a|an|my|your|our|their|his|her|its)$/i.test(name))preference-=5;
    }
    return {...row,expressionEvidence:{modelRank,dictionaryRank,similarity,margin:scores[i],preference,
      origin:row.sense?'WordNet sense':phrase?'generated suggestion':'core vocabulary',scope:'description match'}};
  }).sort((a,b)=>b.expressionEvidence.preference-a.expressionEvidence.preference);
  stages.modelShortlist=head.map(row=>row.id);
  stages.expressionReview=ranked.map(({id,expressionEvidence})=>({id,...expressionEvidence}));
  const seen=new Set();
  const primary=[],related=[];
  for(const row of ranked){
    const signature=phrase?key(row.value).replace(/^to /,''):key(row.value);
    const duplicate=seen.has(signature);
    const tentative=duplicate||row.expressionEvidence.margin<0;
    row.expressionEvidence.match=duplicate?'alternate form':tentative?'related only':'proposed match';
    if(tentative)related.push(row);
    else primary.push(row);
    seen.add(signature);
  }
  if(phrase&&primary.length>=2&&process.env.LI_COMPARE_TERMS!=='0'){
    const choices=primary.slice(0,12);
    const votes=await ask('studio/choose_term',{description:q.meaning,options:choices.map(r=>r.value)});
    const agreed=Boolean(votes?.length===2&&votes[0]===votes[1]&&choices[votes[0]]);
    const winner=agreed&&choices[votes[0]];
    const promote=agreed&&Boolean(winner.sense||winner.expressionEvidence.preference>=choices[0].expressionEvidence.preference-2);
    stages.termChoice={ids:choices.map(r=>r.id),votes,agreed,promote};
    if(promote)primary.unshift(...primary.splice(votes[0],1));
  }
  stages.expressionMatch={proposed:primary.length,related:related.length,reviewed:ranked.length};
  return [...primary,...related,...rows.filter(row=>!pool.has(key(row.value)))];
}

export async function fitPhrases({q,rows,slot,ask,stages,cue}){
  const unique=new Map();
  for(const row of rows)if(!unique.has(key(row.value)))unique.set(key(row.value),row);
  const rewrite=Boolean((slot.previous||q.brief)&&process.env.LI_REWRITE!=='legacy');
  const head=[...unique.values()].filter(row=>!rewrite||row.source==='local-model:insertion'||row.source==='required-sequence').slice(0,18);
  if(!head.length)return rewrite?[]:rows;
  const options=head.map(row=>slot.left.slice(-420)+'[['+row.edit.insertText+']]'+slot.right.slice(0,420));
  const fit=await ask('editorial',{task:'insertion',options});
  if(!validScores(fit,head.length)){
    stages.unreviewedCount=unique.size;
    return rows.filter(r=>r.source==='required-sequence');
  }
  const meaning=rewrite?await ask('editorial',{task:slot.previous?'paraphrase':'directed_gap',options:head.map((row,i)=>
    JSON.stringify({original:slot.previous?slot.left.slice(-280)+slot.previous+slot.right.slice(0,280):undefined,
      revised:slot.previous?slot.left.slice(-280)+row.edit.insertText+slot.right.slice(0,280):options[i],direction:q.brief}))}):
    slot.previous||q.brief?await ask('editorial',{task:'equivalence',options:options.map(passage=>
    JSON.stringify({passage,original:slot.previous,direction:q.brief}))}):null;
  const direction=slot.previous&&q.brief&&rewrite?await ask('editorial',{task:'directed_gap',options:options.map(passage=>
    JSON.stringify({passage,direction:q.brief}))}):null;
  const definition=cue&&process.env.LI_CUE!=='wide'?await ask('editorial',{task:'denotation',options:head.map(row=>JSON.stringify({description:cue,expression:row.value}))}):null;
  const target=cue?await ask('editorial',{task:'cue_match',options:head.map((row,i)=>JSON.stringify({intent:cue,inserted:row.value,sentence:slot.left.slice(-240)+row.edit.insertText+slot.right.slice(0,240)}))}):null;
  const situation=(!slot.previous&&!q.brief||cue&&target?.some(n=>n<0))?await ask('editorial',{task:'situation',options}):null;
  const ranked=head.map((row,i)=>{
    const semantic=validScores(meaning,head.length)?meaning[i]:null;
    const situationMargin=validScores(situation,head.length)?situation[i]:null;
    const directionMargin=validScores(direction,head.length)?direction[i]:null;
    const definitionMargin=validScores(definition,head.length)?definition[i]:null;
    const cueMargin=validScores(target,head.length)?target[i]:null;
    const preference=(definitionMargin??0)*.65+(cueMargin??0)*1.4+fit[i]+.5*(directionMargin??0)+(situationMargin??0)*.65+(semantic??0)*.8+(semantic===null?13:8)/Math.sqrt(i+1)+(row.source==='local-model:insertion'?5:0);
    const disputed=Boolean(cue&&cueMargin!==null&&cueMargin<0&&definitionMargin>0&&fit[i]>0&&situationMargin>0);
    return {...row,fitEvidence:{grammarMargin:fit[i],cueMargin,definitionMargin,disputed,directionMargin,situationMargin,meaningMargin:semantic,originalRank:i+1,preference}};
  }).sort((a,b)=>b.fitEvidence.preference-a.fitEvidence.preference);
  stages.phraseReview=ranked.map(({id,fitEvidence})=>({id,...fitEvidence}));
  stages.modelShortlist=head.map(row=>row.id);
  // The upstream index also contains context-free fragments. Retain those
  // in the trace instead of filling empty screen positions with unreviewed text.
  stages.unreviewedCount=unique.size-head.length;
  return ranked.filter(row=>row.fitEvidence.grammarMargin>=0&&
    (row.fitEvidence.definitionMargin===null||row.fitEvidence.definitionMargin>=0)&&
    (!cue||row.fitEvidence.disputed||row.fitEvidence.cueMargin!==null&&row.fitEvidence.cueMargin>=0)&&
    (row.fitEvidence.meaningMargin===null||row.fitEvidence.meaningMargin>=0)&&
    (row.fitEvidence.directionMargin===null||row.fitEvidence.directionMargin>=0))
    .sort((a,b)=>Number(a.fitEvidence.disputed)-Number(b.fitEvidence.disputed));
}
