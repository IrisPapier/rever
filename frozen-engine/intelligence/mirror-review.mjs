// SPDX-License-Identifier: AGPL-3.0-only
import {grammarLexicon} from '../src/product/grammar.mjs';
import {voiceLines} from './mirror-voice.mjs';
import {assessLine,reviseReading} from './mirror-reading.mjs';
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

export async function orderMirrors(rows,{q,c,lexicon,ask,stages,review,validate}){
  const {explicit,inferred}=mirrorPreferences(q,c);
  const profile=q.mirrorMode??'sentence';
  const formOnly=profile==='form'||!review;
  const context={profile,explicit,inferred,reviewed:0,scope:'form only'};
  stages.mirrorReview=context;
  const rated=rows.map((row,originalRank)=>{
    const words=wordsOf(row.completed.toLowerCase());
    const preferred=explicit.filter(w=>words.includes(w));
    const briefMatches=inferred.filter(w=>words.includes(w));
    const affinity=row.mirrorEvidence?.themeCosine;
    const prior=preferred.length*10+briefMatches.length*(Number.isFinite(affinity)?1:4)+2/Math.sqrt(originalRank+1)+
      (Number.isFinite(affinity)?Math.max(-1,Math.min(5,10*(affinity-.12))):0);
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
  const literary=process.env.LI_READING==='literary'&&profile==='sentence';
  const grounded=literary||process.env.LI_READING==='grounded'&&profile==='sentence';
  const nested=['nested','directed','voice','images'].includes(process.env.LI_READING)&&profile==='sentence';
  const consensus=nested||grounded||process.env.LI_READING==='consensus';
  const semantic=Boolean(stages.mirrorComposition?.images?.admitted||nested&&stages.clauseProjection?.aligned||grounded&&(stages.clauseProjection?.aligned||stages.mirrorComposition&&!stages.mirrorComposition.structuralFallback)|| (consensus?stages.mirrorComposition?.clauses?.admitted:stages.mirrorComposition?.clauses));
  const head=rated.slice(0,semantic?64:40+Math.min(20,axis?.prioritized??0));
  if(head.some(r=>r.completed.length>400))return rated;
  await lexicon.prepare(['esdb','specialist']);
  const lookup=grammarLexicon(lexicon);
  const screen=semantic&&['screen','screen-pick','grounded','literary','consensus','nested','directed','voice','images'].includes(process.env.LI_READING);
  let selected;
  if(screen&&head.length>24){
    const predicted=await ask('mirror-fluency',{options:head.map(r=>r.completed)});
    if(predicted?.length===head.length&&predicted.every(Number.isFinite)){
      const priority=head.map((row,i)=>{
        const syntax=syntaxEvidence(row.completed,lookup),e=row.mirrorEvidence;
        return {row,i,key:predicted[i]+Number(syntax.subjectVerb)*2.5+Math.min(4,e.prior*.65)+
          Number(Boolean(e.grammar))*.25-syntax.opaque.length*2};
      }).sort((a,b)=>b.key-a.key);
      const best=priority.slice(0,24);
      const set=new Set(best.map(x=>x.row));
      for(const entry of priority.slice(24))entry.row.mirrorEvidence.reading='structural draft';
      const first=best.map(x=>x.row);
      rated.splice(0,rated.length,...first,...rated.filter(row=>!set.has(row)));
      head.splice(0,head.length,...first);
      selected=best.map(x=>predicted[x.i]);
      context.screened=priority.length;
    }
  }
  if(process.env.LI_READING==='voice'&&semantic&&validate&&stages.mirrorComposition&&!q.selection&&!q.text.includes('◇')){
    await voiceLines(head,q,ask,validate,context,[...explicit,...inferred].slice(0,6));
    // Punctuation affects the LM token sequence. Never reuse a score for a different surface.
    if(context.voicing?.applied)selected=null;
  }
  const scores=await ask('editorial',{task:profile==='poetry'?'poetic':'fragment',options:head.map(r=>r.completed)});
  if(scores?.length!==head.length||!scores.every(Number.isFinite))return rated;
  const checks=head.flatMap((r,i)=>!axis||r.mirrorEvidence.pattern||r.mirrorEvidence.grammar||scores[i]>=6?[i]:[]);
  const curate=semantic&&['curate','screen-pick'].includes(process.env.LI_READING);
  const flow=semantic&&(process.env.LI_READING==='flow'||curate||screen);
  const sense=selected??(semantic?await ask(flow?'mirror-fluency':'editorial',{task:'mirror_sense',options:head.map(r=>r.completed)}):null);
  const guided=sense?.length===head.length&&sense.every(Number.isFinite);
  if(semantic)context.semanticReview=guided?head.length:0;
  const second=checks.length&&(semantic||axis?.proposed||process.env.LI_FRAME_REVIEW==='1'&&stages.grammaticalFrames)&&profile==='sentence'?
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
    if(guided&&flow){
      const fluency=sense[i];
      const raw=fluency+6;
      const dialogue=evidence.grammar?.includes('?')??false;
      const clear=(sentenceMargin!==null&&sentenceMargin>0&&margin>=0)||syntax.subjectVerb||dialogue&&margin>=8;
      const combined=3.4*raw+3*Math.tanh(margin/10)+2*Math.tanh((sentenceMargin??-8)/10)+
        evidence.prior+score*.25+Number(syntax.subjectVerb)*2-syntax.opaque.length*2;
      Object.assign(evidence,{fluency,preference:combined,reading:((clear&&raw>-2)||(margin>=14&&raw>0))?'suggestion':'structural draft'});
    }else if(guided){
      const dialogue=evidence.grammar?.includes('?')??false;
      const independentClause=sentenceMargin!==null&&sentenceMargin>=2;
      const coherent=sense[i]>=0&&(margin>=0||independentClause);
      const recommend=coherent&&(independentClause||dialogue||syntax.subjectVerb||margin>=12);
      const combined=5*Math.tanh(margin/11)+7*Math.tanh(sense[i]/10)+
        4*Math.tanh((sentenceMargin??-8)/12)+evidence.prior+score*.45+Number(syntax.subjectVerb)*3+
        Number(dialogue)*1.3-syntax.opaque.length*2;
      Object.assign(evidence,{sense:sense[i],preference:combined,reading:recommend?'suggestion':'structural draft'});
    }
  }
  head.sort((a,b)=>b.mirrorEvidence.preference-a.mirrorEvidence.preference);
  const needsChoice=consensus&&head.some(x=>x.mirrorEvidence.pattern==='two imperative clauses'&&
    x.mirrorEvidence.margin>=6&&x.mirrorEvidence.sentenceMargin!=null&&x.mirrorEvidence.sentenceMargin>=-4);
  if(guided&&(curate||needsChoice)){
    const shortlist=head.slice(0,24);
    const choices=await ask('studio/read_clauses',{theme:[...explicit,...inferred].slice(0,8),options:shortlist.map(r=>r.completed)});
    if(Array.isArray(choices)){
      context.editor={offered:shortlist.map(r=>r.id),selected:choices.map(i=>shortlist[i]?.id).filter(Boolean)};
      for(const [i,row] of head.entries()){
        const e=row.mirrorEvidence;
        const rank=choices.indexOf(i);
        e.selected=rank>=0;
        if(e.selected){
          e.preference+=6-rank;
          if(e.margin>=0&&e.fluency>=-8&&!e.syntax.opaque.length)e.reading='suggestion';
        }else if(!e.syntax.subjectVerb&&!(e.sentenceMargin>=8&&e.margin>=6&&e.fluency>=-7)){
          e.reading='structural draft';
        }
      }
      head.sort((a,b)=>b.mirrorEvidence.preference-a.mirrorEvidence.preference);
    }
  }
  if(guided&&consensus){
    // One affirmative choice never suffices to promote a bare fragment.
    for(const {mirrorEvidence:e} of head){
      const standalone=e.sentenceMargin!=null&&e.sentenceMargin>0&&e.margin>=0;
      const parallel=e.selected&&e.pattern==='two imperative clauses'&&e.margin>=6&&e.sentenceMargin!=null&&e.sentenceMargin>=-4;
      const exchange=e.grammar?.includes('?')&&e.margin>=8&&e.sentenceMargin!=null&&e.sentenceMargin>=-6;
      e.support=e.syntax.subjectVerb?'subject and predicate':standalone?'sentence':parallel?'paired commands':exchange?'exchange':null;
      e.reading=e.support&&e.fluency>=-8&&!e.syntax.opaque.length?'suggestion':'structural draft';
    }
  }
  if(nested&&guided){
    for(const row of head)reviseReading(row.mirrorEvidence,row.completed,lookup);
    context.interpreted=head.length;
  }
  if(grounded&&guided&&head.every(r=>r.completed.length<=180)){
    const meanings=await ask('editorial',{task:literary?'strained_line':'concrete_line',options:head.map(r=>r.completed)});
    if(meanings?.length===head.length&&meanings.every(Number.isFinite)){
      context.interpreted=head.length;
      head.forEach((row,i)=>assessLine(row.mirrorEvidence,row.completed,literary?-meanings[i]:meanings[i],lookup,literary));
    }
  }
  if(guided)context.comparisons=head.map(({value,mirrorEvidence:e})=>({value,margin:e.margin,sentence:e.sentenceMargin,fluency:e.fluency,sense:e.sense,reading:e.reading,grammar:e.grammar,interpretation:e.interpretation}));
  if(axis||guided){
    head.sort((a,b)=>Number(b.mirrorEvidence.reading==='suggestion')-Number(a.mirrorEvidence.reading==='suggestion'));
    context.clauseReview=Boolean(independent);
  }
  if((screen||curate)&&guided){
    // Bound runs of the same construction within each quality tier.
    const count=new Map();
    for(const row of head){
      const e=row.mirrorEvidence;
      const parts=wordsOf(row.value.toLowerCase());
      const group=[e.reading,parts[0],parts.at(-1),parts.length,e.grammar??e.pattern??''].join('|');
      e.sameShape=count.get(group)??0;
      count.set(group,e.sameShape+1);
    }
    head.sort((a,b)=>Number(b.mirrorEvidence.reading==='suggestion')-Number(a.mirrorEvidence.reading==='suggestion')||
      (b.mirrorEvidence.preference-3*b.mirrorEvidence.sameShape)-(a.mirrorEvidence.preference-3*a.mirrorEvidence.sameShape));
  }
  return [...head,...rated.slice(head.length)];
}
