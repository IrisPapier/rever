// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';

// A risk can demote a reading. It never changes the document proof.
export function readingRisk(text,lookup){
  const ws=wordsOf(text.toLowerCase());
  if(ws.length<2)return null;
  const [a,b]=ws;
  if(/\b(?:i|you|they|we) (?:is|has|does)\b|\b(?:he|she|it) (?:are|were|have|do)\b/i.test(text))
    return 'pronoun disagreement';
  if(a===ws.at(-1)&&ws.length<=4)return 'echo at both ends';
  if(ws.length===2&&/^(?:am|is|was|are|were|did|does|has|had|will|may|can|could|should|must)$/.test(b))
    return 'unresolved predicate';
  if(/^(is|was|has|does)$/.test(b)){
    const nouns=lookup({key:a,surface:a}).nouns;
    if(nouns.some(x=>x.morphology?.number==='plural')&&!nouns.some(x=>x.morphology?.number==='singular'))
      return 'plural before singular verb';
  }
  return null;
}

export function reviseReading(e,value,lookup){
  const risk=readingRisk(value,lookup);
  const title=['F L','E F J F','D N, D N','M L, M L'].includes(e.grammar);
  const simple=e.grammar&&/^(V D (F )?N|V M (F )?L|I (V|Y) D N)$/.test(e.grammar);
  const question=e.grammar?.endsWith('?')&&value.trim().endsWith('?');
  const echoQuestion=e.grammar?.includes('? ')&&e.sentenceMargin<=0;
  const short=wordsOf(value).length===1;
  const grammatical=(simple||question)&&e.margin>=8&&e.fluency>=-7.8&&!e.syntax.opaque.length;
  e.interpretation={risk,scope:'complete text',construction:question?'question':simple?'verb and object':null};
  if(risk||short){
    e.reading='structural draft'; e.support=null;
    e.preference+=short?1:-10;
  }else if(title&&e.margin>=8&&e.fluency>=-7.5&&!e.syntax.opaque.length){
    e.reading='suggestion';
    e.support='title or parallel phrase';
    e.preference+=3;
  }else if(grammatical){
    e.reading='suggestion';
    e.support??=question?'framed question':'verb and object';
    e.preference+=3;
  }else if(echoQuestion){
    e.preference-=3;
  }
  if(e.support==='sentence'&&e.sentenceMargin>=6)e.preference+=2;
  if(e.support==='paired commands')e.preference+=2;
}

export function assessLine(e,value,margin,lookup,literary=false){
  const risk=readingRisk(value,lookup);
  const count=wordsOf(value).length;
  const compact=count===1&&value.trim().length>=3;
  const grounded=Number.isFinite(margin)&&margin>0;
  const supported=grounded&&e.margin>=0&&!e.syntax.opaque.length&&e.fluency>=-8;
  e.interpretation={margin,risk,scope:'complete text'};
  // Even a fluent echo remains available to the author as a draft.
  if(risk){
    e.reading='structural draft';
    e.support=null;
    e.preference-=10;
  }else if(compact){
    e.reading='structural draft';
    e.support=null;
    e.preference+=2;
  }else if(literary){
    e.interpretation.test='negative question, sign reversed';
    const phrase=e.grammar&&!e.grammar.includes('?')&&e.margin>=6;
    const clear=supported&&(e.sentenceMargin>0||phrase||e.syntax.subjectVerb);
    if(clear){
      e.reading='suggestion';
      e.support??='idiomatic reading';
    }else if(margin<-3&&!e.syntax.subjectVerb){
      e.reading='structural draft';
      e.support=null;
    }
  }else if(supported&&(e.sentenceMargin>0||e.margin>=6||e.syntax.subjectVerb)){
    e.reading='suggestion';
    e.support??='coherent phrase';
  }else if(margin<=-5&&!e.syntax.subjectVerb){
    e.reading='structural draft';
    e.support=null;
  }
  e.preference+=5*Math.tanh(margin/7)+Number(Boolean(e.grammar)&&!risk&&grounded);
}
