// SPDX-License-Identifier: AGPL-3.0-only
// Additive phonetic-only API. Does not mutate lexicon, candidate policy or ranking.
import {normalizedLookup} from "./lexical-tools.mjs";
const V=new Set("AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW".split(" "));
const C=new Set("B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH".split(" "));
const ipaMap=Object.freeze({
 "aɪ":"AY","aʊ":"AW","eɪ":"EY","oʊ":"OW","ɔɪ":"OY","tʃ":"CH","dʒ":"JH",
 "ɑ":"AA","æ":"AE","ə":"AH","ʌ":"AH","ɛ":"EH","ɪ":"IH","i":"IY","ʊ":"UH","u":"UW","ɔ":"AO","ɚ":"ER","ɝ":"ER",
 "b":"B","d":"D","ð":"DH","f":"F","ɡ":"G","g":"G","h":"HH","k":"K","l":"L","m":"M","n":"N","ŋ":"NG","p":"P","ɹ":"R","s":"S","ʃ":"SH","t":"T","θ":"TH","v":"V","w":"W","j":"Y","z":"Z","ʒ":"ZH"
});
const fields=["rhyme","onset","syllables","stress","firstVowel","lastConsonant"];
export function features(phones){
 const tokens=phones.split(" "), bare=tokens.map(t=>t.replace(/[012?]$/,""));
 if(!tokens.every((t,i)=>C.has(t)||(V.has(bare[i])&&/[012?]$/.test(t))))return null;
 const vowels=tokens.map((t,i)=>V.has(bare[i])?i:-1).filter(i=>i>=0);
 if(!vowels.length)return null;
 const stress=vowels.map(i=>tokens[i].at(-1)).join("");
 // Last stressed vowel (same convention as legacy). No guessing stress.
 const tail=vowels.findLast(i=>/[12]$/.test(tokens[i]))??(vowels.length===1?vowels[0]:null);
 const complete=!stress.includes("?");
 return {phonemes:phones,syllables:vowels.length,stress:complete?stress:null,
  rhyme:tail===null?null:bare.slice(tail).join(" "),onset:bare.slice(0,vowels[0]).join(" "),
  firstVowel:bare[vowels[0]],lastConsonant:C.has(bare.at(-1))?bare.at(-1):null};
}
export function convertIPA(raw){
 if(typeof raw!=="string"||!raw.length)return null;
 // Do not erase unsupported phones/diacritics. Only standard affricate tie bars.
 let s=raw.normalize("NFC").replace(/^\/(.*)\/$/u,"$1").replace(/^\[(.*)\]$/u,"$1")
 .replace(/t[͜͡]ʃ/gu,"tʃ").replace(/d[͜͡]ʒ/gu,"dʒ");
 const tokens=[];let pending=null,marked=false;
 while(s.length){
   const ch=s[0];
   if(ch==="ˈ"||ch==="ˌ"){if(pending!==null)return null;pending=ch==="ˈ"?"1":"2";marked=true;s=s.slice(1);continue;}
   if(ch==="."){s=s.slice(1);continue;}
   // Only following a vowel, treat length as noncontrastive in this broad US crosswalk.
   if(ch==="ː"){if(!/[012]$/.test(tokens.at(-1)??""))return null;s=s.slice(1);continue;}
   const p=Object.hasOwn(ipaMap,s.slice(0,2))?s.slice(0,2):ch;
   if(!Object.hasOwn(ipaMap,p))return null;
   const t=ipaMap[p];
   if(V.has(t)){tokens.push(t+(pending??"0"));pending=null;}else tokens.push(t);
   s=s.slice(p.length);
 }
 if(pending!==null)return null;
 return features(tokens.map(t=>!marked&&t.endsWith("0")?t.slice(0,-1)+"?":t).join(" "));
}
export function createPhoneticResolver(lex,{moby={}}={}){
 function resolve(word,{allowMoby=false,allowInferred=false}={}){
   const key=normalizedLookup(word), p=lex.pronunciations(key);
   const attested=p.arpabet.filter(x=>x.syllables).map(x=>({...x,format:"arpabet",dialect:x.source==="user"?"user-declared":"US"}));
   const ipa=p.ipa.map(x=>{const f=convertIPA(x.value);return f?{...f,...x,format:"ipa-crosswalk",dialect:"US/unspecified"}:null;});
   const supplemental=(Object.hasOwn(moby,key)?moby[key]:[]).map(x=>{const f=features(x);return f?{...f,source:"moby",status:"supplemental-attested",format:"moby-crosswalk",dialect:"unspecified"}:null;});
   // Keep earlier authority, but do not silently imply absent stress or source certainty.
   let variants=attested.length?attested:ipa.filter(Boolean);
   let unresolved=!attested.length&&ipa.some(x=>!x);
   if(!variants.some(x=>x.rhyme)&&allowMoby&&supplemental.some(x=>x?.rhyme)){
     variants=[...variants,...supplemental.filter(Boolean)];
     unresolved ||= supplemental.some(x=>!x);
   }
   if(!variants.some(x=>x.rhyme)&&allowInferred){
     variants=[...variants,...lex.pronunciations(key,{allowInferred:true}).arpabet.filter(x=>x.status==="inferred"&&x.syllables).map(x=>({...x,format:"arpabet",dialect:"US"}))];
   }
   return {word:key,status:variants.some(x=>x.rhyme)?"known":"unknown",variants,unresolved,rawIPA:p.ipa,alternativeMoby:supplemental.filter(Boolean)};
 }
 function rhyme(a,b,options){
   const left=resolve(a,options),right=resolve(b,options);
   const A=left.variants.map(x=>x.rhyme).filter(Boolean), B=right.variants.map(x=>x.rhyme).filter(Boolean);
   const match=A.find(x=>B.includes(x));
   return {status:match?"yes":!A.length||!B.length||left.unresolved||right.unresolved||[...left.variants,...right.variants].some(x=>!x.rhyme)?"unknown":"no",match:match??null,left,right};
 }
 function createIndex({profile="default",includeNames=false,allowMoby=false,allowInferred=false,field="rhyme"}={}){
   if(!fields.includes(field))throw Error("Unknown phonetic field");
   const index=new Map();let known=0,total=0;
   for(const word of lex.candidateKeys({profile,includeNames})){
     total++;const rows=resolve(word,{allowMoby,allowInferred}).variants;const seen=new Set();
     for(const row of rows){
       const key=row[field];if(key==null||key===""||seen.has(key))continue;
       seen.add(key);if(!index.has(key))index.set(key,[]);
       index.get(key).push({word,source:row.source,status:row.status});
     }
     if(seen.size)known++;
   }
   return Object.freeze({known,total,field,find:value=>[...(index.get(value)??[])].sort((a,b)=>a.word.localeCompare(b.word))});
 }
 return Object.freeze({resolve,rhyme,createIndex});
}
