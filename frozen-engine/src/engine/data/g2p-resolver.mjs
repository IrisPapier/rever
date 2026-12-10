// SPDX-License-Identifier: AGPL-3.0-only
// Experimental additive wrapper. Existing resolver and all mature modules unchanged.
export function createG2PResolver(base,g2p,lex){
 function resolve(word,{allowG2P=false,unguardedG2P=false,...options}={}){
  const original=base.resolve(word,options);
  if(!allowG2P||original.variants.some(x=>x.rhyme))return original;
  const predicted=g2p.predict(original.word,{unguarded:unguardedG2P});
  if(!predicted)return original;
  return {...original,status:"known",variants:[...original.variants,predicted],prediction:"provisional"};
 }
 function rhyme(a,b,{allowG2P=false,unguardedG2P=false,...options}={}){
  if(!allowG2P)return base.rhyme(a,b,options);
  const left=resolve(a,{allowG2P,unguardedG2P,...options}),right=resolve(b,{allowG2P,unguardedG2P,...options});
  if(!left.prediction&&!right.prediction)return base.rhyme(a,b,options);
  const A=left.variants.map(x=>x.rhyme).filter(Boolean),B=right.variants.map(x=>x.rhyme).filter(Boolean);
  const match=A.find(x=>B.includes(x));
  return {status:match?"yes":!A.length||!B.length||left.unresolved||right.unresolved||[...left.variants,...right.variants].some(x=>!x.rhyme)?"unknown":"no",match:match??null,left,right,provisional:true};
 }
 function createIndex({allowG2P=false,unguardedG2P=false,field="rhyme",profile="default",includeNames=false,...options}={}){
  if(!allowG2P)return base.createIndex({field,profile,includeNames,...options});
  if(!["rhyme","onset","syllables","stress","firstVowel","lastConsonant"].includes(field))throw Error("Unknown phonetic field");
  const map=new Map();let known=0,total=0;
  for(const word of lex.candidateKeys({profile,includeNames})){
   total++;const seen=new Set();
   for(const row of resolve(word,{allowG2P,unguardedG2P,...options}).variants){
    const key=row[field];if(key==null||key===""||seen.has(key))continue;
    seen.add(key);if(!map.has(key))map.set(key,[]);map.get(key).push({word,source:row.source,status:row.status});
   }
   if(seen.size)known++;
  }
  return Object.freeze({known,total,field,find:value=>[...(map.get(value)??[])].sort((a,b)=>a.word.localeCompare(b.word))});
 }
 return Object.freeze({resolve,rhyme,createIndex});
}
