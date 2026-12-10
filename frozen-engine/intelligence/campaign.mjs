// SPDX-License-Identifier: AGPL-3.0-only
import {usableAction} from './sign-copy.mjs';
import {wordsOf} from './contract.mjs';

const tokens=s=>wordsOf(s.toLowerCase());
const pairs=a=>a.slice(1).map((w,i)=>a[i]+' '+w);
const share=(a,b)=>a.filter(w=>b.includes(w)).length/Math.max(1,a.length);
const margin=v=>Math.tanh((v-9)/10);
export async function posterReview(rows,brief,ask,stages,c={},subject=brief){
  const variant=process.env.LI_MESSAGE??'off';
  const situated=variant==='situated';
  const context=variant==='context';
  const dispatch=variant==='dispatch'||context;
  const anchored=(variant==='anchored'||situated||dispatch)&&Boolean(stages.placement?.placement);
  const blend=anchored||variant==='blend'&&Boolean(stages.placement?.placement);
  const head=rows.slice(0,blend?16:12), contexts=head.map(r=>JSON.stringify({brief,value:r.value}));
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
  const focused=blend||placement&&['both','rank','source2rank','editorrank','leadscore','diverse','varied'].includes(variant);
  const required=c.requiredWords??[];
  const questions=focused&&variant!=='varied'&&!anchored?head.map(row=>JSON.stringify({brief:subject,placement,required,slogan:row.value})):[];
  const integrity=questions.length&&questions.every(s=>Buffer.byteLength(s)<=1200)?await ask('editorial',{task:'message_integrity',options:questions}):null;
  const complete=integrity?.length===head.length&&integrity.every(Number.isFinite);
  if(placement)stages.placement.message={variant,reviewed:complete?head.length:0};
  const source=pairs(tokens(brief));
  const summary=stages.campaignConcept||(paired?brief.split('\n')[0]:null);
  const stem=w=>{const s=w.replace(/(?:ing|ed|s)$/,'');return focused&&s.length>4?s.replace(/e$/,''):s};
  const cues=value=>new Set(tokens(value).filter(w=>w.length>2&&!/^(and|the|with|for|from|your|into|out|this|that|has|its|are|not|all|how|you|our|can)$/.test(w)).map(stem));
  const topic=summary?cues(summary):new Set();
  if(['source2rank','editorrank','leadscore','diverse','varied'].includes(variant))for(const w of tokens('advertise launch invite encourage promote help please introduce announce offer ask create show start campaign slogan get try')){
    topic.delete(stem(w));
  }
  const pool=head.map((r,i)=>{
    const e=r.copyEvidence, w=tokens(r.value);
    const echo=share(pairs(w),source);
    if(placement){
      const flags=unconfirmedDetails(r.value,brief);
      if(anchored){
        const speed=s=>[...s.toLowerCase().matchAll(/\b(?:in (?:seconds|minutes|hours)|overnight|same[- ]day|instantly|flawlessly|guaranteed)\b/g)].map(m=>m[0]);
        const supplied=new Set(speed(subject));
        flags.push(...speed(r.value).filter(t=>!supplied.has(t)));
      }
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
    const coherence=complete?integrity[i]:null;
    const confidence=complete?2.5*Math.tanh(coherence/9)+1.45*Math.tanh((distinctive??0)/10)+.8*Math.tanh(sense[i]/10):0;
    const specificityBonus=['source2rank','editorrank','leadscore','diverse','varied'].includes(variant)?Math.min(3,matched.length*1.1)-Number(!matched.length)*1.25:0;
    const grounding=blend?Math.min(3,matched.length*1.05)-Number(!matched.length)*1.6:0;
    const fidelity=anchored?1.7*Math.tanh((distinctive??0)/9)+1.15*Math.tanh((clarity??0)/10)+
      Number(placement==='standalone')*.85*Math.min(3,matched.length)-
      Number(w.length<=2&&placement!=='onsite')*2:0;
    // A shared keyword cannot outweigh strong negative evidence about intent.
    const mismatch=anchored&&distinctive!=null&&distinctive<0?Math.min(5,-distinctive/3):0;
    // A generic action at the right venue cannot substitute for the requested action.
    const actionFit=situated&&placement==='onsite'&&clarity!==null&&distinctive!==null?
      2.6*Math.tanh(Math.min(clarity,distinctive,sense[i])/6):0;
    const onsite=dispatch&&placement==='onsite';
    const action=onsite?usableAction(r.value,subject):null;
    const immediate=onsite?Number(Boolean(action?.verb&&action.terms.length>0))*1.45+
      (clarity!=null&&distinctive!=null&&distinctive>0&&sense[i]>0?1.6*Math.tanh(clarity/7):0):0;
    // A place or device invented to fit a compulsory word can change the
    // action. Record the unsupported cue separately from hard constraints.
    const doubts=context&&placement?unsupportedMechanism(r.value,subject):[];
    if(doubts.length)e.review.push('check location or mechanism');
    const balance=context&&clarity!=null&&distinctive!=null?
      1.45*Math.tanh(Math.min(clarity,distinctive)/6)-Number(doubts.length>0)*4-
      Number(placement==='brand'&&new Set(w).size*1.7<w.length)*2:0;
    const base=balance+immediate+actionFit+fidelity-mismatch+grounding+specificityBonus+confidence+settingFit+detail-overrun-Number(vague)*3+anchors+specificity-Math.max(0,Math.min(2,(risk[i]+13)/6))+0.7*margin(fit[i])+0.55*margin(sense[i])+0.65*margin(hook[i])
      +1.9*(e.briefCosine??0)-0.35*echo-0.09*Math.max(0,w.length-(placement==='standalone'?12:7))
      -Number(e.review.includes('open-ending'))-2*Number(e.claims.length>0);
    e.poster={placement,clarity,matched,distinctive,...(situated?{actionFit}:{}),...(onsite?{action,immediate}:{}),...(context?{doubts,balance}:{}),...(complete?{integrity:coherence,confidence}:{}),publicRisk:risk[i],literalHarm,fit:fit[i],coherence:sense[i],hook:hook[i],briefBigramShare:echo,base};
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
      const starts=focused?chosen.filter(c=>c.w[0]===p.w[0]).length:0;
      const repeatedPair=focused&&p.w.length>1&&chosen.some(c=>c.w[0]===p.w[0]&&c.w[1]===p.w[1]);
      p.priority=p.base-(placement?2.3:1.25)*overlap-Math.min(3,starts*.85+Number(repeatedPair)*1.3);
    }
    pool.sort((a,b)=>b.priority-a.priority);
    const next=pool.shift();
    if(next.r.copyEvidence.poster.overlap>=0.85)similar.push(next);
    else chosen.push(next);
  }
  stages.poster={source:'same model editorial comparisons plus encoder similarity, no human ratings',reviewed:head.length,
    nearDuplicates:similar.map(({r})=>({id:r.id,value:r.value})),
    heldForReview:held.map(({r})=>({id:r.id,value:r.value,evidence:r.copyEvidence.poster,
      unconfirmed:r.copyEvidence.claims,review:r.copyEvidence.review})),
    alternatives:chosen.map(({r})=>({id:r.id,value:r.value,evidence:r.copyEvidence.poster}))};
  // Never let an unreviewed overflow option bypass the placement checks.
  return [...chosen.map(({r})=>r),...(blend?[]:rows.slice(head.length))];
}

// Requiring a literal word does not establish that a date, price or claim is true.
export function heldNotice(items,required=[]){
  const words=new Set(required.map(w=>w.toLowerCase()));
  const claims=[...new Set(items.flatMap(item=>item.unconfirmed??[]).map(w=>w.toLowerCase()))];
  const overlap=claims.filter(w=>words.has(w));
  if(overlap.length)return {stage:'poster',reason:'required-detail',terms:overlap,
    message:'The required wording may imply an unconfirmed detail ('+overlap.slice(0,4).join(', ')+'). Explain its intended meaning in the brief, or change the requirement.'};
  if(claims.length&&items.every(item=>item.unconfirmed?.length))return {stage:'poster',reason:'unconfirmed-details',terms:claims,
    message:'Every option added a detail outside the brief. State verified facts in the brief, or try another batch.'};
  return {stage:'poster',reason:'editorial-review',message:'All lines were held for editorial review. Try a more specific audience or brief.'};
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

// Spend a second drafting pass only when the first pool lacks material.
// These diagnostics never reject an existing, verified candidate.
export function supplementalDraft(rows,subject,required=[]){
  const ignore=new Set('with from their here that your this when through just into invite announce encourage help launch show promote introduce please advertise'.split(' '));
  const root=w=>w.replace(/(?:ing|ed|s)$/,'').replace(/e$/,'');
  const keys=new Set(tokens(subject).filter(w=>w.length>=4&&!ignore.has(w)).map(root));
  const openings=new Set();
  let best=0;
  for(const {value} of rows){
    const terms=tokens(value);
    openings.add(terms[0]);
    best=Math.max(best,new Set(terms.map(root).filter(t=>keys.has(t))).size);
  }
  const reason=rows.length<5?'small pool':required.length&&openings.size<=3?'repeated openings':
    keys.size>=2&&best<2?'few subject cues':null;
  return {reason,openings:openings.size,best,subjectTerms:keys.size};
}

export function unsupportedMechanism(value,source){
  const tokensOf=s=>new Set(tokens(s).map(w=>w.replace(/s$/,'')));
  const stated=tokensOf(source);
  const details=[...tokensOf(value)].filter(w=>
    /^(?:kiosk|scanner|checkout|terminal|button|barcode|counter|qr|lobby|entrance|exit|fountain|funnel|machine|lever|receipt|booth|screen|locker|downspout|sensor|dispenser|handle|switch|aisle|register|gate|reception|basement|courtyard|desk|bin)$/.test(w));
  return details.filter(w=>!stated.has(w));
}
