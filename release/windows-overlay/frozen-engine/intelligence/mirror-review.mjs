// SPDX-License-Identifier: AGPL-3.0-only
import {grammarLexicon} from '../src/product/grammar.mjs';
import {wordsOf} from './contract.mjs';

const frame=new Set('an the and or mirror piece poem palindrome palindromic about create compose include write has uses with contain contains including including need needs want must use words word please for from short long line phrase using featuring set text featuring around'.split(' '));

export function mirrorPreferences(q,c){
  const required=new Set((c.requiredWords??[]).map(w=>w.toLowerCase()));
  const explicit=(q.preferredWords??[]).map(w=>w.toLowerCase());
  const brief=q.brief??(q.selection||q.text.includes('◇')?'':q.text);
  const inferred=wordsOf(brief.toLowerCase()).filter(w=>/^[a-z]{3,24}$/.test(w)&&!frame.has(w)&&!required.has(w));
  return {explicit,inferred:[...new Set(inferred)].slice(0,8)};
}

// A possible subject-predicate reading is useful even when a language model
// prefers more familiar nouns. Record the reading as positive evidence only.
function syntaxEvidence(text,lookup){
  const words=wordsOf(text.toLowerCase());
  const readings=words.map(key=>lookup({key,surface:key}));
  let subjectVerb=false;
  if(words.length===2){
    const plural=readings[0].nouns.some(n=>n.morphology?.number==='plural');
    const pronoun=['i','you','we','they'].includes(words[0]);
    subjectVerb=(plural||pronoun)&&readings[1].verbs.some(v=>['base','infinitive'].includes(v.morphology?.verbForm));
  }
  const opaque=words.filter((w,i)=>w.length<3&&!readings[i].pos.size);
  return {subjectVerb,opaque};
}

export async function orderMirrors(rows,{q,c,lexicon,ask,stages,review}){
  const {explicit,inferred}=mirrorPreferences(q,c);
  const profile=q.mirrorMode??'sentence';
  const formOnly=profile==='form'||!review;
  const context={profile,explicit,inferred,reviewed:0,scope:'form only'};
  stages.mirrorReview=context;
  const rated=rows.map((row,originalRank)=>{
    const words=wordsOf(row.completed.toLowerCase());
    const preferred=explicit.filter(w=>words.includes(w));
    const briefMatches=inferred.filter(w=>words.includes(w));
    const prior=preferred.length*10+briefMatches.length*4+2/Math.sqrt(originalRank+1);
    return {...row,mirrorEvidence:{...row.mirrorEvidence,originalRank:originalRank+1,preferred,briefMatches,
      reading:'form only',prior}};
  }).sort((a,b)=>b.mirrorEvidence.prior-a.mirrorEvidence.prior);
  if(formOnly||!rated.length)return rated;
  const axis=stages.mirrorComposition?.axis;
  if(axis&&q.explore&&rated.length>40){
    // Keep earlier high-priority material, but move the review window past it.
    const start=24+((q.explore.batch*16)%(rated.length-24));
    const next=rated.splice(start,16);
    rated.splice(24,0,...next);
    context.window={start,count:next.length};
  }
  const head=rated.slice(0,40+Math.min(20,axis?.prioritized??0));
  if(head.some(r=>r.completed.length>400))return rated;
  await lexicon.prepare(['esdb','specialist']);
  const lookup=grammarLexicon(lexicon);
  const scores=await ask('editorial',{task:profile==='poetry'?'poetic':'fragment',options:head.map(r=>r.completed)});
  if(scores?.length!==head.length||!scores.every(Number.isFinite))return rated;
  const checks=head.flatMap((r,i)=>!axis||r.mirrorEvidence.pattern||scores[i]>=6?[i]:[]);
  const second=checks.length&&(axis?.proposed||process.env.LI_FRAME_REVIEW==='1'&&stages.grammaticalFrames)&&profile==='sentence'?
    await ask('editorial',{task:'standalone_mirror',options:checks.map(i=>head[i].completed)}):null;
  const independent=second?.length===checks.length?Object.fromEntries(checks.map((idx,i)=>[idx,second[i]])):null;
  context.scope='complete text reading with optional subject-predicate evidence';
  context.reviewed=head.length;
  for(const [i,row] of head.entries()){
    const evidence=row.mirrorEvidence;
    const syntax=syntaxEvidence(row.completed,lookup);
    const margin=scores[i];
    const sentenceMargin=independent?.[i]??null;
    const clause=sentenceMargin>=8&&margin>=0;
    const bridge=axis&&evidence.pattern&&margin>=8&&sentenceMargin>0;
    const supported=clause||bridge||syntax.subjectVerb||margin>=16&&(!Number.isFinite(evidence.score)||evidence.score>-2);
    const score=Number.isFinite(evidence.score)?Math.max(-3,Math.min(1,evidence.score)):0;
    const speculative=evidence.pattern==='two imperative clauses'&&!clause;
    const preference=(speculative?-8:clause?6:bridge?4:0)+8*Math.tanh(margin/10)+evidence.prior+score+(syntax.subjectVerb?6:0)-syntax.opaque.length*2;
    Object.assign(evidence,{syntax,margin,sentenceMargin,preference,reading:supported&&!speculative?'suggestion':'structural draft'});
  }
  head.sort((a,b)=>b.mirrorEvidence.preference-a.mirrorEvidence.preference);
  if(axis){
    head.sort((a,b)=>Number(b.mirrorEvidence.reading==='suggestion')-Number(a.mirrorEvidence.reading==='suggestion'));
    context.clauseReview=Boolean(independent);
  }
  return [...head,...rated.slice(head.length)];
}
