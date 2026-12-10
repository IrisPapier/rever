// SPDX-License-Identifier: AGPL-3.0-only
import {features} from '../src/engine/data/phonetic-resolver.mjs';

// A line fits if one listed pronunciation per word realizes its target.
// Unknown sounds are retained as missing evidence, never guessed from spelling.
export function scanLine(words,target,pronunciations){
 const unknown=[],terms=[];
 // Bit n is set iff a listed reading of the prefix has n syllables.
 let totals=1n;
 for(const word of words){
   const phones=pronunciations?.(word.toLowerCase().replaceAll('’',"'"))??[];
   const counts=[...new Set(phones.map(p=>features(p)?.syllables).filter(Number.isInteger))].sort((a,b)=>a-b);
   terms.push({word,counts});
   if(!counts.length){unknown.push(word);continue}
   totals=counts.reduce((bits,n)=>bits|(totals<<BigInt(n)),0n);
 }
 const actual=unknown.length?null:[...totals.toString(2)].reverse().flatMap((v,i)=>v==='1'?[i]:[]);
 const fits=actual===null?null:actual.includes(target);
 const remaining=actual?.filter(v=>v<=target).map(v=>target-v).reverse()??null;
 return {target,actual,fits,terms,unknown,remaining};
}

// Assign one common ending to every repeated letter and a distinct ending to
// different letters. Augmenting paths avoid enumerating all pronunciations.
function assignDistinct(groups){
  const owners=new Map();
  function visit(letter,visited){
    for(const ending of groups.get(letter)){
      if(visited.has(ending))continue;
      visited.add(ending);
      if(!owners.has(ending)||visit(owners.get(ending),visited)){
        owners.set(ending,letter);return true;
      }
    }
    return false;
  }
  for(const letter of groups.keys())if(!visit(letter,new Set()))return null;
  return Object.fromEntries([...owners].map(([ending,letter])=>[letter,ending]));
}
export function scanScheme(lines,scheme,targets,wordsOf,phones){
  const groups=new Map(),optimistic=new Map(),evidence=[];
  if(lines.length!==scheme.length)return {fits:false,lineCount:lines.length,lines:evidence};
  for(const [i,line] of lines.entries()){
    const letter=scheme[i].toUpperCase();
    if(letter==='.')continue;
    if(line.includes('◇')||(!line.trim()&&lines.some(l=>l.includes('◇')))){
      // Preserve every other line, without treating a word before the gap as
      // the final rhyme or consuming a rhyme assignment for an open line.
      evidence.push({line:i,letter,word:null,keys:[],unresolved:true,state:'pending'});
      continue;
    }
    const words=wordsOf(line),end=words.pop();
    if(!end)return {fits:false,lines:evidence,line:i};
    const variants=(phones?.(end.toLowerCase().replaceAll('’',"'"))??[]).map(features).filter(Boolean);
    const possible=new Set();
    let unresolved=!variants.length;
    for(const variant of variants){
      const remaining=targets?targets[i]-variant.syllables:null;
      if(remaining!==null&&remaining<0)continue;
      const suffixFits=remaining===null?true:scanLine(words,remaining,phones).fits;
      if(suffixFits===false)continue;
      if(suffixFits===null||!variant.rhyme){unresolved=true;continue}
      possible.add(variant.rhyme);
    }
    evidence.push({line:i,letter,word:end,keys:[...possible],unresolved,
      state:possible.size?'observed':unresolved?'unverified':'fail'});
    if(!unresolved){
      const bound=optimistic.get(letter);
      optimistic.set(letter,bound?new Set([...bound].filter(k=>possible.has(k))):possible);
    }
    const prior=groups.get(letter);
    groups.set(letter,prior?new Set([...prior].filter(k=>possible.has(k))):possible);
  }
  const assignments=assignDistinct(groups);
  // A group with only unknown lines can take an otherwise unused key.
  // Known collisions remain failures even if another line is unpronounceable.
  for(const letter of groups.keys())if(!optimistic.has(letter))optimistic.set(letter,new Set(['?'+letter]));
  const pending=evidence.some(r=>r.state==='pending');
  const fixedFits=assignments?true:assignDistinct(optimistic)?null:false;
  return {source:'CMUdict',fits:pending?null:fixedFits,assignments:pending?null:assignments,lines:evidence,
    ...(pending?{fixedFits,fixedAssignments:assignments}:{})};
}

// Keep a complete phrase from a model line when it already fits the budget.
// Prefer punctuation-separated clauses and word boundaries that can stand as
// an English verse line. This is a generation preference, never a rejection
// criterion for an author's own text.
const weakEnd=new Set('a an the and or but to of in into by from with that whose my your his her its our their'.split(' '));
const weakStart=new Set('the and or but'.split(' '));
export function lineFragments(attempts,target,initial,accept){
  const options=[];
  for(const {line,proof} of attempts){
    const terms=proof.checks[0].observed.lines[0].terms;
    for(let start=0;start<terms.length;start++){
      let sums=new Set([0]);
      for(let j=start;j<terms.length;j++){
        sums=new Set([...sums].flatMap(n=>terms[j].counts.map(k=>k+n)).filter(n=>n<=target));
        if(!sums.size)break;
        if(!sums.has(target)||start===0&&j===terms.length-1)continue;
        const first=terms[start].word,last=terms[j].word;
        if(initial&&!first.toLowerCase().startsWith(initial.toLowerCase())||weakEnd.has(last.toLowerCase()))continue;
        if(start&&weakStart.has(first.toLowerCase()))continue;
        const text=terms.slice(start,j+1).map(t=>t.word).join(' ');
        const candidate=text[0].toUpperCase()+text.slice(1);
        if(accept(candidate)){
          const cost=(start?2:0)+(j===terms.length-1?0:1)+(terms.length-(j-start+1))*.2;
          options.push({candidate,cost});
        }
      }
    }
  }
  return options.sort((a,b)=>a.cost-b.cost)[0]?.candidate;
}
