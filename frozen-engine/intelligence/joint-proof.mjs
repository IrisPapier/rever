// SPDX-License-Identifier: AGPL-3.0-only
import {mirrorSpans} from './form-locations.mjs';
import {wordsOf} from './contract.mjs';
const normalized=s=>s.normalize('NFC');
const fold=s=>normalized(s).toLowerCase();

// Bounds apply to this editor's contract: independent nonempty lexical slots,
// no words spanning the markers. They are not general impossibility claims
// about an author who may remove a marker or change the fixed document.
export function amendFeasibility(result,text,c){
  const chunks=text.split('◇'), slots=chunks.length-1;
  const words=chunks.flatMap(p=>wordsOf(p).map(fold));
  const fixed=chunks.map(normalized);
  const add=(rule,reason,observed)=>result.conflicts.push({rules:[rule],reason,observed});
  const spans=mirrorSpans(text);
  if(spans.length===2)add('palindrome','fixed outer letters disagree',{leftSpan:spans[0],rightSpan:spans[1]});
  if(c.maxWords&&words.length+slots>c.maxWords)add('maxWords','fixed words and nonempty gaps exceed budget',words.length+slots);
  const minLength=fixed.reduce((n,s)=>n+[...s].length,slots);
  if(c.maxChars&&minLength>c.maxChars)add('maxChars','fixed characters and nonempty gaps exceed budget',minLength);
  const excluded=new Set(fold(c.excludeLetters??''));
  const letter=[...fold(chunks.join(' '))].find(ch=>excluded.has(ch));
  if(letter)add('excludeLetters','forbidden character in fixed text',letter);
  for(const word of c.bannedWords??[])if(words.includes(fold(word)))add('bannedWords','forbidden whole word in fixed text',word);
  const prefix=[...fixed[0]];
  for(const p of c.positions??[])if(p.index<prefix.length&&prefix[p.index]!==normalized(p.char))add('positions','position contradicts fixed prefix',p.index);
  if(result.conflicts.length)result.state='conflict';
  result.scope='jointly fill each marker with nonempty words; preserve every fixed segment';
}

// Characters may only change case strictly inside an editable gap. The full
// proof still checks exact Unicode positions in the completed document.
export function applyCase(words,parts,positions){
  if(!positions?.length)return words;
  const next=words.slice();
  let offset=0;
  for(let i=0;i<words.length;i++){
    offset+=[...normalized(parts[i])].length;
    const s=[...normalized(words[i])];
    for(const p of positions){
      const at=p.index-offset;
      if(at>=0&&at<s.length&&/^[a-z]$/i.test(p.char)&&p.char.toLowerCase()===s[at].toLowerCase())s[at]=p.char;
    }
    next[i]=s.join('');
    offset+=s.length;
  }
  return next;
}
