// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';

const lower=s=>s.normalize('NFC').toLowerCase();
const letters=s=>[...s.matchAll(/[a-z]/gi)];
export function feasibility(c,slot=null){
  const conflicts=[];
  const add=(rules,reason,observed)=>conflicts.push({rules,reason,observed});
  const required=new Set((c.requiredWords??[]).map(lower)),banned=new Set((c.bannedWords??[]).map(lower));
  const excluded=new Set(lower(c.excludeLetters??''));
  for(const w of required){
    if(banned.has(w))add(['requiredWords','bannedWords'],'same word required and banned',w);
    if([...w].some(ch=>excluded.has(ch)))add(['requiredWords','excludeLetters'],'required word contains a forbidden letter',w);
  }
  if(c.maxWords&&required.size>c.maxWords)add(['requiredWords','maxWords'],'more distinct required words than word slots',required.size);
  if(c.maxChars){
    // NFC code points. Every distinct required token needs its own letters,
    // and between consecutive tokens at least one delimiter must be present.
    const count=Math.max(c.minWords??1,required.size);
    const lowerBound=[...required].reduce((n,w)=>n+(/^[a-z0-9'-]+$/.test(w)?w.length:1),0)
      +(count-required.size)+count-1;
    if(lowerBound>c.maxChars)add(['requiredWords','minWords','maxChars'],'required words and separators exceed the character budget',lowerBound);
  }
  if(c.acrostic&&[...lower(c.acrostic)].some(ch=>excluded.has(ch)))add(['acrostic','excludeLetters'],'required initial is forbidden',c.acrostic);
  if(c.maxWords&&c.syllablesPerLine?.length>c.maxWords)add(['syllablesPerLine','maxWords'],'each metered line needs a pronounced word',c.syllablesPerLine.length);
  const positions=new Map();
  for(const p of c.positions??[]){
    const ch=p.char.normalize('NFC');
    if(positions.has(p.index)&&positions.get(p.index)!==ch)add(['positions'],'conflicting characters at one position',p.index);
    positions.set(p.index,ch);
    if(c.maxChars&&p.index>=c.maxChars)add(['positions','maxChars'],'required position exceeds character budget',p.index);
    if(excluded.has(lower(ch)))add(['positions','excludeLetters'],'required character is forbidden',p);
  }
  if(slot){
    const {left,right}=slot,fixed=lower(left+' '+right),chars=[...left.normalize('NFC'),...right.normalize('NFC')];
    if(c.excludeLetters&&[...fixed].some(ch=>excluded.has(ch)))add(['excludeLetters'],'forbidden letter in fixed text',[...excluded].filter(ch=>fixed.includes(ch)));
    if(c.maxChars&&chars.length>c.maxChars)add(['maxChars'],'fixed characters exceed budget',chars.length);
    // Adjacent joiners can make a former word part of a new lexical unit.
    // Only reason about fixed word counts when the gap is a separate token.
    if(!/[\p{L}\p{N}'’-]$/u.test(left)&&! /^[\p{L}\p{N}'’-]/u.test(right)){
      const fixedWords=wordsOf(fixed),keys=new Set(fixedWords);
      for(const w of banned)if(keys.has(w))add(['bannedWords'],'banned whole word in fixed text',w);
      if(c.maxWords&&fixedWords.length+1>c.maxWords)add(['maxWords'],'no room for one additional word',fixedWords.length);
    }
    if(c.palindrome){
      const a=letters(left),b=letters(right).reverse();
      for(let i=0;i<Math.min(a.length,b.length);i++){
        if(lower(a[i][0])===lower(b[i][0]))continue;
        const j=left.length+1+b[i].index;
        add(['palindrome'],'fixed outer letters disagree',{leftSpan:[a[i].index,a[i].index+1],rightSpan:[j,j+1]});break;
      }
    }
  }
  return {state:conflicts.length?'conflict':'undetermined',scope:slot?'one nonempty word or phrase inserted; other text fixed':'declared document constraints',conflicts};
}
