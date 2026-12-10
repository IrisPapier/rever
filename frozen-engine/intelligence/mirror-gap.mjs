// SPDX-License-Identifier: AGPL-3.0-only
import {palindromeKey} from '../src/engine/data/federated-lexicon.mjs';
import {segmentMirror} from './mirror-search.mjs';

const reverse=s=>[...s].reverse().join('');
function mirror(s){
  for(let l=0,r=s.length-1;l<r;l++,r--)if(s[l]!==s[r])return false;
  return true;
}
function lowerBound(rows,key){
  let lo=0,hi=rows.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(rows[mid][0]<key)lo=mid+1;else hi=mid;
  }
  return lo;
}
function partners(leading,sorted,exact,flipped){
  const out=[];
  // B is shorter: it mirrors the beginning and the leftover part is central.
  for(let k=1;k<=leading.length;k++){
    if(!mirror(leading.slice(k)))continue;
    const part=leading.slice(0,k),key=flipped?part:reverse(part);
    out.push(...(exact.get(key)??[]));
  }
  // B is longer: the extra prefix of B must itself be a palindrome.
  for(let i=lowerBound(sorted,leading);i<sorted.length;i++){
    const [key,row]=sorted[i];
    if(!key.startsWith(leading))break;
    if(key.length>leading.length&&mirror(key.slice(leading.length)))out.push(row);
  }
  return out;
}
function fixedOuter(left,right){
  const a=[...left.matchAll(/[a-z]/gi)], b=[...right.matchAll(/[a-z]/gi)].reverse();
  const paired=Math.min(a.length,b.length);
  for(let i=0;i<paired;i++){
    if(a[i][0].toLowerCase()!==b[i][0].toLowerCase()){
      const j=left.length+1+b[i].index;
      return {state:'conflict',leftSpan:[a[i].index,a[i].index+1],rightSpan:[j,j+1],pair:[a[i][0],b[i][0]],paired:i};
    }
  }
  return {state:'compatible',paired,left:a.slice(paired).map(m=>m[0]).join('').toLowerCase(),
    right:b.slice(paired).reverse().map(m=>m[0]).join('').toLowerCase()};
}
// Soft spelling costs only. An abbreviation or a repeated word can be intentional.
function bridgeScore(value,lexicon){
  const words=value.split(' ');
  const keys=words.map(w=>w.toLowerCase());
  const frequencies=keys.map(w=>Math.min(5,lexicon.frequency(w)??0));
  const weakest=Math.min(...frequencies);
  const average=frequencies.reduce((a,b)=>a+b,0)/words.length;
  let score=(weakest+average)/2-.9*(words.length-1);
  for(const word of words){
    if(word.length===1&&!/^[ai]$/i.test(word))score-=4;
    else if(/^[A-Z]{2,}$/.test(word))score-=2;
    else if(word.length>1&&/^[A-Z]/.test(word))score-=.7;
  }
  score-=1.2*(words.length-new Set(keys).size);
  if(/^(a|an|the|of|in|to|i|my|your|our|on|and|or|by|with|for|at|as|from|if)$/i.test(words.at(-1)))score-=1.2;
  return score;
}
export function mirrorGap(lexicon){
  let inventory;
  function prepare(){
    if(inventory)return inventory;
    const words=[];
    for(const key of lexicon.candidateKeys()){
      const entry=lexicon.searchRecord(key),letters=palindromeKey(entry.surface);
      if(letters)words.push({surface:entry.surface,letters,freq:lexicon.frequency(key)??0});
    }
    const sortScore=w=>w.freq-(/^[A-Z]/.test(w.surface)&&w.surface!=='I'?1.5:0)-(w.letters.length===1?1:0);
    words.sort((a,b)=>sortScore(b)-sortScore(a));
    const centers=words.filter(w=>mirror(w.letters)&&w.letters.length>1);
    const centralWords=[...centers,...words.filter(w=>w.letters.length===1)];
    const exact=new Map(),forward=[],backward=[];
    words.forEach(row=>{
      if(!exact.has(row.letters))exact.set(row.letters,[]);
      exact.get(row.letters).push(row);
      forward.push([row.letters,row]);backward.push([reverse(row.letters),row]);
    });
    const byKey=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;
    inventory={words,centers,centralWords,exact,forward:forward.sort(byKey),backward:backward.sort(byKey)};
    return inventory;
  }
  // For a nonempty residue the far word must overlap its reverse. Restrict the
  // second lookup to the unmatched part of the longer side. Shorter words
  // need exact prefix lookups, longer ones form one contiguous sorted range.
  function outerWords(residue,sorted,exact,flipped){
    const rows=[];
    for(let n=1;n<residue.length;n++){
      const key=residue.slice(0,n);
      for(const row of exact.get(flipped?key:reverse(key))??[])rows.push([key,row]);
    }
    const first=lowerBound(sorted,residue);
    for(let j=first;j<sorted.length&&sorted[j][0].startsWith(residue);j++){
      if(rows.length>=4096)return {rows,complete:false};
      rows.push(sorted[j]);
    }
    return {rows,complete:true};
  }
  function solve(draft,c){
    const [left,right]=draft.split('◇'),fixed=fixedOuter(left,right);
    if(fixed.state==='conflict')return {fixed,proposals:[],exhausted:true};
    const {words,centers,centralWords,exact,forward,backward}=prepare(),proposals=new Set();
    const add=value=>{if(value&&mirror(fixed.left+palindromeKey(value)+fixed.right))proposals.add(value)};
    const flipped=Boolean(fixed.right),remaining=fixed.left||reverse(fixed.right);
    const sorted=flipped?forward:backward;
    const singles=remaining?partners(remaining,sorted,exact,flipped):centralWords;
    for(const row of singles)add(row.surface);
    let completePairs=false;
    if(remaining.length>0&&remaining.length<=96){
      const matching=outerWords(remaining,sorted,exact,flipped);
      completePairs=matching.complete;
      for(const [key,outer] of matching.rows){
        let inner;
        if(key.length===remaining.length)inner=centralWords;
        else if(key.length<remaining.length)inner=partners(remaining.slice(key.length),sorted,exact,flipped);
        else inner=partners(key.slice(remaining.length),flipped?backward:forward,exact,!flipped);
        for(const row of inner)add(flipped?outer.surface+' '+row.surface:row.surface+' '+outer.surface);
      }
    }
    if(!completePairs&&remaining.length<=96){
      const anchors=new Set([...words.slice(0,1200),...(c.requiredWords??[]).flatMap(w=>exact.get(palindromeKey(w))??[])]);
      for(const a of anchors){
        const leading=remaining+(flipped?reverse(a.letters):a.letters);
        for(const b of partners(leading,sorted,exact,flipped)){
          add((flipped?[b,a]:[a,b]).map(w=>w.surface).join(' '));
        }
      }
    }
    const required=(c.requiredWords??[]).filter(w=>/^[a-z]+$/i.test(w));
    const pivot=[...new Set(['',...required.filter(w=>mirror(w.toLowerCase())),...centers.slice(0,24).map(w=>w.surface)])];
    const find=key=>{
      const entry=lexicon.searchRecord(key);
      return entry&&{surface:entry.surface,frequency:lexicon.frequency(key)};
    };
    const residue=fixed.left||fixed.right;
    if(residue.length<=96){
      const seed=[...new Set([...required,''])];
      for(const w of seed){
        const tail=fixed.left?fixed.left+palindromeKey(w):palindromeKey(w)+fixed.right;
        // A required word can start (or finish) a longer missing bridge.
        const side=fixed.left||!fixed.right?'left':'right';
        for(let n=0;n<=tail.length;n++){
          const leftover=side==='left'?tail.slice(n):tail.slice(0,tail.length-n);
          if(!mirror(leftover))continue;
          const needed=reverse(side==='left'?tail.slice(0,n):tail.slice(tail.length-n));
          for(const path of segmentMirror(needed,find)){
            const terms=side==='left'?[w,...path.words]:[...path.words,w];add(terms.filter(Boolean).join(' '));
          }
        }
        const counterpart=reverse(tail);
        for(const center of pivot){
          const fill=side==='left'?palindromeKey(center)+counterpart:counterpart+palindromeKey(center);
          for(const path of segmentMirror(fill,find)){
            const terms=side==='left'?[w,...path.words]:[...path.words,w];add(terms.filter(Boolean).join(' '));
          }
        }
      }
    }
    const ranked=[...proposals].map(value=>({value,score:bridgeScore(value,lexicon)}));
    ranked.sort((a,b)=>b.score-a.score);
    return {fixed,completePairs,proposals:ranked.map(row=>row.value),exhausted:false};
  }
  solve.index=prepare;
  return solve;
}
