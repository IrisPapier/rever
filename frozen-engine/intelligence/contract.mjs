// SPDX-License-Identifier: AGPL-3.0-only
import {normalizeReadings,draftPhones,attribution} from './readings.mjs';
import {scanLine,scanScheme} from './verse-form.mjs';
import {mirrorConstraint} from '../src/product/diagnostics.mjs';
import {InputError,wordConstraints} from '../src/product/studio.mjs';

export const studios=['best','words','slogan','poetry','acrostic','palindrome','phrase','creative','dictionary','writing'];
export const wordFields=['prefix','suffix','contains','excludes','pattern','pos','anagram','letters','min','max','rhymeWith','syllables'];
export const textFields=['pronunciations','maxChars','minWords','maxWords','lineCount','syllablesPerLine','rhymeScheme','acrostic','palindrome','requiredWords','bannedWords','excludeLetters','positions'];
export const wordsOf=t=>t.normalize('NFC').match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)??[];
export const stableId=s=>'text:'+encodeURIComponent(s.normalize('NFC'));
export function fields(v,allowed){
  if(!v||typeof v!=='object'||Array.isArray(v))throw new InputError('expected an object');
  for(const k of Object.keys(v))if(!allowed.includes(k))throw new InputError('unsupported field '+k);
}
export function constraints(input={}){
  fields(input,textFields);
  for(const k of ['maxChars','minWords','maxWords','lineCount']){
    if(k in input && (!Number.isSafeInteger(input[k])||input[k]<1||input[k]>(k==='lineCount'?32:8000)))throw new InputError(k);
  }
  if('rhymeScheme' in input){
    const v=input.rhymeScheme;
    if(typeof v!=='string'||!/^[A-Za-z.]{1,32}$/.test(v)||!/[A-Za-z]/.test(v))throw new InputError('rhymeScheme');
    if([input.lineCount,input.acrostic?.length,input.syllablesPerLine?.length].some(n=>n&&n!==v.length))throw new InputError('conflicting rhyme line count');
  }
  if('syllablesPerLine'in input){
    const v=input.syllablesPerLine;
    if(!Array.isArray(v)||!v.length||v.length>32||v.some(n=>!Number.isInteger(n)||n<1||n>64))throw new InputError('syllablesPerLine');
    if(input.lineCount&&v.length!==input.lineCount||input.acrostic&&v.length!==input.acrostic.length)throw new InputError('conflicting line counts');
  }
  if(input.minWords>input.maxWords)throw new InputError('word count range');
  if('palindrome'in input && typeof input.palindrome!=='boolean')throw new InputError('palindrome');
  if('acrostic'in input && (typeof input.acrostic!=='string'||!/^[a-z]{1,32}$/i.test(input.acrostic)))throw new InputError('acrostic');
  if(input.acrostic && input.lineCount && input.acrostic.length!==input.lineCount)throw new InputError('line count contradicts acrostic');
  for(const k of ['requiredWords','bannedWords'])if(k in input && (!Array.isArray(input[k])||input[k].length>32||input[k].some(w=>typeof w!=='string'||w.length>80||wordsOf(w)[0]!==w)))throw new InputError(k);
  if('excludeLetters'in input && (typeof input.excludeLetters!=='string'||!/^[a-z]{1,26}$/i.test(input.excludeLetters)))throw new InputError('excludeLetters');
  if('positions'in input){
    if(!Array.isArray(input.positions)||input.positions.length>32)throw new InputError('positions');
    for(const p of input.positions){
      fields(p,['index','char']);
      if(!Number.isSafeInteger(p.index)||p.index<0||p.index>7999||typeof p.char!=='string'||Array.from(p.char.normalize('NFC')).length!==1)throw new InputError('positions');
    }
  }
  if ('pronunciations' in input) return {...input,pronunciations:normalizeReadings(input.pronunciations)};
  return input;
}
export function filters(input={}){
  fields(input,wordFields);
  input={...input};
  for(const k of ['min','max']){
    if(Number.isSafeInteger(input[k]))input[k]=String(input[k]);
  }
  wordConstraints(input);
  if('syllables' in input&&(!Number.isInteger(input.syllables)||input.syllables<1||input.syllables>32))throw new InputError('syllables');
  if('rhymeWith' in input&&(typeof input.rhymeWith!=='string'||input.rhymeWith.length>80||!/^[a-z]+(?:['’-][a-z]+)*$/i.test(input.rhymeWith)))throw new InputError('rhymeWith');
  return input;
}
export function verify(text,c,pronunciations){
  pronunciations=draftPhones(c.pronunciations,pronunciations);
  const normalized=text.normalize('NFC'), chars=Array.from(normalized), words=wordsOf(normalized);
  const keys=new Set(words.map(w=>w.toLowerCase())), lines=normalized.replace(/\r\n?/g,'\n').split('\n');
  const initials=lines.map(l=>l.match(/^\s*([a-z])/i)?.[1]?.toLowerCase()??'-').join('');
  const partial=!text.trim()||text.includes('◇');
  const checks=[];
  const record=(rule,ok,observed)=>checks.push({rule,expected:c[rule],observed,state:partial?'pending':ok===null?'unverified':ok?'pass':'fail'});
  if(c.maxChars)record('maxChars',chars.length<=c.maxChars,chars.length);
  if(c.minWords)record('minWords',words.length>=c.minWords,words.length);
  if(c.maxWords)record('maxWords',words.length<=c.maxWords,words.length);
  if(c.lineCount)record('lineCount',lines.length===c.lineCount,lines.length);
  if(c.syllablesPerLine){
    const targets=c.syllablesPerLine;
    const rawLines=text.split(/\r\n?|\n/);
    let cursor=0;
    const scans=lines.slice(0,targets.length).map((line,i)=>{
      const span=[cursor,cursor+rawLines[i].length];
      cursor=span[1]+(text.startsWith('\r\n',span[1])?2:1);
      const tokens=wordsOf(line);
      // Symbols may be pronounced. Count only ordinary prose punctuation silently.
      const symbols=line.replace(/[\p{L}\p{M}\p{N}\s.,!?:;'"’‘“”()…—–-]/gu,'');
      const unknownSymbols=symbols.replaceAll('◇','');
      if(unknownSymbols)tokens.push(unknownSymbols);
      const scan=scanLine(tokens,targets[i],pronunciations);
      const open=line.includes('◇')||(!line.trim()&&partial);
      const state=open?'pending':scan.fits===null?'unverified':scan.fits?'pass':'fail';
      return {...scan,span,state,fits:open?null:scan.fits};
    });
    const fit=lines.length!==targets.length||scans.some(s=>s.fits===false)?false:scans.some(s=>s.fits===null)?null:true;
    record('syllablesPerLine',fit,{...attribution(c.pronunciations,words),interpretation:'one allowed pronunciation per word',spanUnit:'UTF-16 [start,end)',lines:scans,lineCount:lines.length});
  }
  if(c.rhymeScheme){
    const rhyme=scanScheme(lines,c.rhymeScheme,c.syllablesPerLine,wordsOf,pronunciations);
    if(c.syllablesPerLine){
      const independent=scanScheme(lines,c.rhymeScheme,null,wordsOf,pronunciations);
      rhyme.rhymeOnlyFits=independent.fits;
      rhyme.rhymeOnlyAssignments=independent.assignments;
      for(const [i,row] of rhyme.lines.entries())row.rawKeys=independent.lines[i]?.keys??[];
    }
    record('rhymeScheme',rhyme.fits,{...rhyme,...attribution(c.pronunciations,c.syllablesPerLine?words:rhyme.lines.map(line=>line.word).filter(Boolean))});
  }
  if(c.acrostic){
    record('acrostic',initials===c.acrostic.toLowerCase(),initials);
    checks.at(-1).lines=[...c.acrostic].map((expected,i)=>{
      const actual=initials[i]??null;
      const missing=partial&&(!lines[i]?.trim()||lines[i].trimStart().startsWith('◇'));
      return {line:i,expected,actual:missing?null:actual,state:missing?'pending':actual===expected.toLowerCase()?'pass':'fail'};
    });
  }
  if(c.palindrome){const m=mirrorConstraint(text);record('palindrome',m.status==='unknown'?null:m.status==='pass',m.evidence);}
  if(c.requiredWords){const missing=c.requiredWords.filter(w=>!keys.has(w.toLowerCase()));record('requiredWords',!missing.length,{missing});}
  if(c.bannedWords){const found=c.bannedWords.filter(w=>keys.has(w.toLowerCase()));record('bannedWords',!found.length,{found});}
  if(c.excludeLetters){const found=[...new Set(c.excludeLetters.toLowerCase())].filter(ch=>normalized.toLowerCase().includes(ch));record('excludeLetters',!found.length,{found});}
  if(c.positions){const at=c.positions.map(p=>chars[p.index]??null);record('positions',at.every((ch,i)=>ch===c.positions[i].char.normalize('NFC')),at);}
  return {state:partial?'pending':checks.some(k=>k.state==='fail')?'fail':checks.some(k=>k.state==='unverified')?'unverified':'pass',checks};
}
