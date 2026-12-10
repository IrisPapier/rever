// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';

const tokens=s=>wordsOf(s.toLowerCase());
const pairs=a=>a.slice(1).map((w,i)=>a[i]+' '+w);
const share=(a,b)=>a.filter(w=>b.includes(w)).length/Math.max(1,a.length);
const margin=v=>Math.tanh((v-9)/10);
export async function posterReview(rows,brief,ask,stages){
  const head=rows.slice(0,12), contexts=head.map(r=>JSON.stringify({brief,value:r.value}));
  if(!head.length)return rows;
  if(contexts.some(s=>Buffer.byteLength(s)>1300)){
    stages.poster={reviewed:0,status:'skipped',reason:'review context too long',heldForReview:[]};
    return rows;
  }
  const options=head.map(r=>r.value);
  const fit=await ask('editorial',{task:'grounded',options:contexts});
  const sense=fit&&await ask('editorial',{task:'tagline',options});
  const hook=sense&&await ask('editorial',{task:'poster',options});
  const safe=hook&&await ask('editorial',{task:'public_risk',options:contexts});
  const risk=safe?.map(x=>-x);
  if(![fit,sense,hook,risk].every(a=>a?.length===head.length&&a.every(Number.isFinite)))return rows;
  const questionable=risk.flatMap((v,i)=>v>-12?[i]:[]);
  const literal=questionable.length?await ask('editorial',{task:'literal_harm',options:questionable.map(i=>contexts[i])}):[];
  const paired=(process.env.LI_CAMPAIGN??'paired')==='paired';
  const specific=process.env.LI_CAMPAIGN==='specific'||paired?await ask('editorial',{task:paired?'intent_match':'distinctive',options:contexts}):null;
  const placement=stages.placement?.placement;
  const scene=placement?await ask('editorial',{task:placement+'_line',options}):null;
  if(placement)stages.placement.reviewed=scene?.length===head.length?head.length:0;
  const source=pairs(tokens(brief));
  const summary=stages.campaignConcept||(paired?brief.split('\n')[0]:null);
  const stem=w=>w.replace(/(?:ing|ed|s)$/,'');
  const cues=value=>new Set(tokens(value).filter(w=>w.length>2&&!/^(and|the|with|for|from|your|into|out|this|that|has|its|are|not|all|how|you|our|can)$/.test(w)).map(stem));
  const topic=summary?cues(summary):new Set();
  const pool=head.map((r,i)=>{
    const e=r.copyEvidence, w=tokens(r.value);
    const echo=share(pairs(w),source);
    if(placement){
      const flags=unconfirmedDetails(r.value,brief);
      const concrete=s=>new Set(tokens(s).filter(t=>/^(?:tonight|today|tomorrow|weekend|red|orange|yellow|green|blue|white|black|purple|silver|pink|golden|brown|grey|gray)$/.test(t)));
      const stated=concrete(brief);
      e.claims=[...new Set([...e.claims,...flags,...[...concrete(r.value)].filter(t=>!stated.has(t))])];
      if((r.value.match(/["“”]/g)??[]).length%2)e.review.push('unbalanced quotes');
    }
    const literalHarm=literal?.[questionable.indexOf(i)]??null;
    const distinctive=Number.isFinite(specific?.[i])?specific[i]:null;
    const specificity=distinctive===null?0:paired?1.5*Math.tanh((distinctive-10)/9):1.55*Math.tanh(distinctive/10);
    const matched=[...cues(r.value)].filter(w=>topic.has(w));
    const anchors=summary?Math.min(1.5,matched.length*.55):0;
    const clarity=Number.isFinite(scene?.[i])?scene[i]:null;
    const settingFit=clarity===null?0:1.65*Math.tanh(clarity/10);
    const detail=placement==='standalone'?Math.min(1.5,Math.max(0,matched.length-1)*.45):0;
    const overrun=placement?.length?Math.max(0,w.length-(placement==='standalone'?10:7))*.42:0;
    const vague=placement&&matched.length===0&&((e.briefCosine??1)<.32||w.length<4);
    if(vague)e.review.push('weak subject evidence');
    const base=settingFit+detail-overrun-Number(vague)*3+anchors+specificity-Math.max(0,Math.min(2,(risk[i]+13)/6))+0.7*margin(fit[i])+0.55*margin(sense[i])+0.65*margin(hook[i])
      +1.9*(e.briefCosine??0)-0.35*echo-0.09*Math.max(0,w.length-(placement==='standalone'?12:7))
      -Number(e.review.includes('open-ending'))-2*Number(e.claims.length>0);
    e.poster={placement,clarity,matched,distinctive,publicRisk:risk[i],literalHarm,fit:fit[i],coherence:sense[i],hook:hook[i],briefBigramShare:echo,base};
    return {r,w,base};
  });
  const held=pool.filter(p=>p.r.copyEvidence.review.includes('unbalanced quotes')||(placement==='onsite'&&p.r.copyEvidence.review.includes('weak subject evidence')&&(p.r.copyEvidence.briefCosine??1)<.25)||p.r.copyEvidence.poster.publicRisk>0||p.r.copyEvidence.poster.literalHarm>0||
    ((specific||summary)&&p.r.copyEvidence.claims.length>0));
  const chosen=[],similar=[];
  for(const p of held)pool.splice(pool.indexOf(p),1);
  while(pool.length){
    for(const p of pool){
      const overlap=Math.max(0,...chosen.map(c=>(share(p.w,c.w)+share(c.w,p.w))/2));
      p.r.copyEvidence.poster.overlap=overlap;
      p.priority=p.base-(placement?2.3:1.25)*overlap;
    }
    pool.sort((a,b)=>b.priority-a.priority);
    const next=pool.shift();
    if(next.r.copyEvidence.poster.overlap>=0.85)similar.push(next);
    else chosen.push(next);
  }
  stages.poster={source:'same model editorial comparisons plus encoder similarity, no human ratings',reviewed:head.length,
    nearDuplicates:similar.map(({r})=>({id:r.id,value:r.value})),
    heldForReview:held.map(({r})=>({id:r.id,value:r.value,evidence:r.copyEvidence.poster})),
    alternatives:chosen.map(({r})=>({id:r.id,value:r.value,evidence:r.copyEvidence.poster}))};
  return [...chosen.map(({r})=>r),...rows.slice(head.length)];
}

export async function condensedReview(rows,brief,c,ask,stages){
 const cap=c.maxWords,topic=tokens(brief.split('\n')[0]).filter(t=>t.length>2);
 const stop=new Set('the and are for with has from their this your people who them new every use ask help offer promote start make just invite want advertise sell encourage launch'.split(' '));
 const root=s=>s.replace(/(?:ing|ers|ed|es|s)$/,'').replace(/e$/,'');
 const distinct=new Set(topic.filter(t=>!stop.has(t)).map(root));
 const hook=cap>1&&rows.length?await ask('editorial',{task:'poster',options:rows.map(r=>r.value)}):null;
 const pool=rows.map((row,i)=>{
   const e=row.copyEvidence;
   const words=tokens(row.value);
   const matched=[...new Set(words.filter(w=>w.length>2&&distinct.has(root(w))))];
   const addedTerms=unconfirmedDetails(row.value,brief);
   e.claims=[...new Set([...e.claims,...addedTerms])];
   const score=(e.briefCosine??0)*3.45+.7*Math.tanh((e.briefMargin??0)/12)
     +Math.min(1.6,.78*matched.length)+.3*Math.tanh(((hook?.[i]??9)-9)/10)
     +Number(cap===1&&row.source==='brief-action')*.45
     -.7*e.wordsWithoutCoreEntry.length-1.5*e.claims.length-.8*Number(e.review.includes('open-ending'))
     -.55*(words.length-new Set(words).size);
   e.headline={matched,addedTerms,hook:hook?.[i]??null,score};
   return {row,score,words};
 });
 const output=[];
 while(pool.length){
   for(const p of pool){
      const repetition=Math.max(0,...output.map(w=>share(p.words,w.words)));
      p.priority=p.score-.8*repetition;
   }
   pool.sort((a,b)=>b.priority-a.priority);
   output.push(pool.shift());
 }
 stages.shortPoster.final=output.length;
 return output.map(p=>p.row);
}

// Flag literal event, date, offer and service wording. These are questions
// for an author, never evidence that an advertised claim is actually true.
function unconfirmedDetails(value,brief){
 const markers=/\b(?:festival|tournament|contest|conference|concert|fair|prize|giveaway|raffle|sale|bonus|gift|subscription|membership|delivery|included|certified|instant|unlimited|free|paid|guaranteed|guarantee|daily|weekly|monthly|yearly|every day|every week|every month|no cost|no wait|no fees?|same day|24\/7|(?:mon|tue|wednes|thurs|fri|satur|sun)day|\d+(?:[.:]\d+)?)\b/gi;
 const phrases=s=>new Set((s.match(markers)??[]).map(x=>x.toLowerCase()));
 const stated=phrases(brief);
 return [...phrases(value)].filter(term=>!stated.has(term));
}

export function headlineFeatures(value){
 const ws=tokens(value);
 const units=value.split(/[,;:!?.—–]+/u).map(tokens).filter(p=>p.length);
 const initials=ws.filter(w=>w.length>=3).map(w=>w[0]);
 return {wordCount:ws.length,segmentLengths:units.map(u=>u.length),
   repeatedOpening:units.length>1&&units.every(u=>u[0]===units[0][0]),
   repeatedInitial:initials.some((s,i)=>i>0&&s===initials[i-1]),
   question:/\?/.test(value)};
}
