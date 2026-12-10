// SPDX-License-Identifier: AGPL-3.0-only
// A closed pair need not finish the search. Join it across a grammatical
// connector or a second closed phrase, keeping its character proof separate.
import {grammarLexicon} from '../src/product/grammar.mjs';
const rev=s=>[...s].reverse().join('');
const prep='in on of by with upon at after for from into over through to under off about as'.split(' ');
const neg='no not never neither nor without only even ever still just also'.split(' ');
const det='a an the our its my his her their your each any some every all'.split(' ');
const aux='did do does can will shall would might may must should could'.split(' ');
const people='i you we they he she it'.split(' ');
export function axisReadings(options,lexicon,reversible){
 const lookup=grammarLexicon(lexicon);
 const result=new Map(),pairs=[];
 const entry=w=>lookup({key:w,surface:w});
 const base=r=>r.verbs.some(v=>['base','infinitive'].includes(v.morphology?.verbForm));
 const emit=(a,link,b,pattern)=>{
   const tokens=[a,...link,b],key=tokens.join('');
   if(key!==rev(key)||new Set(tokens).size!==tokens.length)return;
   if(pattern==='two imperative clauses')tokens[2]+=',';
   const value=tokens.map((w,i)=>!i||w==='i'?w[0].toUpperCase()+w.slice(1):w).join(' ');
   result.set(value,{value,pattern});
 };
 for(const {value} of options){
   const parts=value.toLowerCase().split(' '),[a,b]=parts;
   if(parts.length!==2||a.length<2||rev(a)!==b||a===b)continue;
   const l=entry(a),r=entry(b);
   if(l.nouns.length&&base(r)){
     for(const v of aux)emit(a,[v],b,'subject + auxiliary + base form');
     for(const p of people)for(const v of [...neg,...aux])emit(a,[p,v],b,'fronted object + subject + modifier');
   }
   if((base(l)||l.nouns.length)&&r.nouns.length){
     for(const p of prep)for(const d of [...neg,...det]){
       if(neg.includes(d)&&!['no','nor','neither'].includes(d)&&base(l))emit(a,[d,p],b,'modifier + preposition');
       if(det.includes(d)||d==='no')emit(a,[p,d],b,'preposition + determiner');
     }
   }
   pairs.push([a,b]);
 }
 // Expand through interior lexical boundaries. Prefer complete content words
 // inside matched preposition/determiner pairs to arbitrary short segments.
 for(const [a,b] of pairs){
   if(!base(entry(a))||!entry(b).nouns.length)continue;
   for(const p of prep)for(const d of [...neg,...det]){
     if(rev(p)!==d)continue;
     for(const w of reversible){
       const back=rev(w);
       if(!entry(w).nouns.length||!base(entry(back)))continue;
       if(result.size>=56)break;
       emit(a,[p,w,back,d],b,'two imperative clauses');
     }
   }
 }
 return [...result.values()].slice(0,56);
}
