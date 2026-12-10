// SPDX-License-Identifier: AGPL-3.0-only
import {palindromeKey} from '../src/engine/data/federated-lexicon.mjs';
import {applyCase} from './joint-proof.mjs';
import {wordsOf} from './contract.mjs';
import {segmentMirror} from './mirror-search.mjs';

const reverse=s=>[...s].reverse().join('');
const balanced=s=>s===reverse(s);
const lower=s=>s.toLowerCase();

function lowerBound(list,prefix){
  let lo=0,hi=list.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(list[mid][0]<prefix)lo=mid+1;
    else hi=mid;
  }
  return lo;
}

// Fixed letters read inward. Once a new word is chosen, every surviving
// unmatched letter constrains the opposite gap, even across intervening text.
function cancel(left,right){
  const n=Math.min(left.length,right.length);
  if(left.slice(0,n)!==right.slice(0,n))return null;
  return {left:left.slice(n),right:right.slice(n)};
}

function candidates(index,need,side,last,seeds,stats){
  const backwards=side==='right';
  const orient=backwards?reverse:x=>x;
  const matching=new Map();
  function consider(row){
    const value=orient(row.letters);
    const overlap=Math.min(value.length,need.length);
    if(value.slice(0,overlap)!==need.slice(0,overlap))return;
    if(last&&!balanced(value.slice(overlap)+need.slice(overlap)))return;
    if(!matching.has(row.surface))matching.set(row.surface,row);
  }
  for(const row of seeds)consider(row);
  if(!need){
    const list=last?index.centralWords:index.words;
    for(const row of list.slice(0,800))consider(row);
    if(list.length>800)stats.limited=true;
  }else{
    for(let n=1;n<=Math.min(need.length,80);n++){
      for(const row of index.exact.get(orient(need.slice(0,n)))??[])consider(row);
    }
    const list=backwards?index.backward:index.forward;
    let count=0;
    for(let i=lowerBound(list,need);i<list.length&&list[i][0].startsWith(need);i++){
      if(++count>2400){stats.limited=true;break}
      consider(list[i][1]);
    }
    if(need.length<=48&&need.length>2){
      const lookup=k=>index.exact.get(k)?.[0];
      for(const path of segmentMirror(orient(need),k=>{
        const row=lookup(k);
        return row&&{surface:row.surface,frequency:row.freq};
      })){
        if(path.words.length>1&&path.words.length<=4){
          consider({surface:path.words.join(' '),letters:orient(need),freq:2});
        }
      }
    }
  }
  const priority=row=>row.bonus??(Math.min(row.freq??0,6)
    -(/^[A-Z]/.test(row.surface)&&row.surface!=='I'?1.2:0)
    -(row.letters.length===1&&!/^[ai]$/i.test(row.surface)?5:0)
    -(row.letters.length===need.length&&need?0:.4));
  return [...matching.values()].sort((a,b)=>priority(b)-priority(a));
}

export function jointMirror(text,c,index,preferred=[],budget=30000){
  const raw=text.split('◇');
  const parts=raw.map(palindromeKey);
  const spans=[...text.matchAll(/◇/gu)].map(m=>[m.index,m.index+1]);
  const fixed=new Set(wordsOf(raw.join(' ')).map(lower));
  const required=[...new Set((c.requiredWords??[]).map(lower))].filter(w=>!fixed.has(w));
  const fixedCount=raw.flatMap(wordsOf).length;
  const positions=c.positions??[];
  function compatiblePrefix(words,through){
    if(!positions.length)return true;
    let offset=0;
    for(let i=0;i<=through;i++){
      for(const [text,editable] of [[raw[i],false],[words[i],true]]){
        const chars=[...text.normalize('NFC')];
        for(const pos of positions){
          const got=chars[pos.index-offset],wanted=pos.char.normalize('NFC');
          if(got!==undefined&&got!==wanted&&!(editable&&/^[a-z]$/i.test(wanted)&&lower(got)===lower(wanted)))return false;
        }
        offset+=chars.length;
      }
    }
    return true;
  }
  const maxExtra=c.maxWords?c.maxWords-fixedCount:Infinity;
  const excluded=new Set(lower(c.excludeLetters??''));
  const banned=new Set((c.bannedWords??[]).map(lower));
  const anchors=[...new Set([...required,...preferred.map(lower)])].filter(w=>/^[a-z]+$/i.test(w));
  const seeds=anchors.map(w=>({surface:w,letters:w,freq:4,bonus:required.includes(w)?14:9}));
  const stats={fixedParts:raw.length,gaps:spans.length,budget,visited:0,pruned:0,limited:false,
    scope:'bounded joint mirror search; one lexical item per gap plus exact segmentations'};
  const results=new Map();
  const root=cancel(parts[0],reverse(parts.at(-1)));
  if(!root)return {options:[],stats:{...stats,outerConflict:true}};
  let frontier=[{...root,lo:0,hi:spans.length-1,words:[],score:0}];
  const cache=new Map();
  stats.layers=[];
  for(let depth=0;depth<spans.length&&frontier.length;depth++){
    // A wide early frontier must not exhaust every later gap's budget.
    const ceiling=Math.floor(budget*(depth+1)/spans.length);
    const next=[];
    const last=depth===spans.length-1;
    for(const state of frontier){
      const {left,right,lo,hi}=state;
      const sides=left?['right']:right||last?['left']:['left','right'];
      for(const side of sides){
        const onLeft=side==='left';
        const need=onLeft?right:left;
        const signature=side+last+need;
        if(!cache.has(signature))cache.set(signature,candidates(index,need,side,last,seeds,stats));
        const choices=cache.get(signature);
        const maxBreadth=depth===0?800:last?80:64;
        if(choices.length>maxBreadth)stats.limited=true;
        for(const row of choices.slice(0,maxBreadth)){
          if(stats.visited>=ceiling){stats.limited=true;break}
          stats.visited++;
          const surface=row.surface;
          if(banned.has(lower(surface))||excluded.size&&[...lower(surface)].some(ch=>excluded.has(ch)))continue;
          const words=state.words.slice();
          words[onLeft?lo:hi]=surface;
          if(onLeft&&!compatiblePrefix(words,lo)){stats.pruned++;continue}
          const tokens=wordsOf(words.join(' ')).map(lower);
          const used=new Set(tokens);
          const unseen=required.filter(w=>!used.has(w));
          if(tokens.length+Math.max(unseen.length,spans.length-depth-1)>maxExtra){stats.pruned++;continue}
          const score=state.score+Math.min(row.freq??0,5)
            -(/^[A-Z]/.test(surface)&&surface!=='I'?1.4:0)
            -(/^[A-Z]{2,}$/.test(surface)?2:0)
            -(row.letters.length<2&&!/^[ai]$/i.test(surface)?4:0)
            -(state.words.includes(surface)?1:0)
            +(required.includes(lower(surface))&&!state.words.includes(surface)?8:0)+(preferred.includes(lower(surface))?3:0);
          if(last){
            if(required.some(w=>!used.has(w)))continue;
            const written=applyCase(words,raw,c.positions);
            const completed=raw.map((part,i)=>part+(written[i]??'')).join('');
            if(!balanced(palindromeKey(completed)))continue;
            const edits=spans.map((span,i)=>({span,spanUnit:'UTF-16 [start,end)',insertText:written[i]}));
            results.set(completed,{completed,edits,score});
          }else{
            const rest=onLeft?cancel(row.letters+parts[lo+1],right):
              cancel(left,reverse(row.letters)+reverse(parts[hi]));
            if(!rest){stats.pruned++;continue}
            next.push({...rest,lo:lo+Number(onLeft),hi:hi-Number(!onLeft),words,score});
          }
        }
      }
      if(stats.visited>=ceiling){stats.limited=true;break}
    }
    stats.layers.push({depth,visited:stats.visited,ceiling,expanded:next.length});
    next.sort((a,b)=>b.score-a.score);
    // Keep distinct partial assignments, including states with the same residue.
    const seen=new Set();
    frontier=[];
    for(const node of next){
      const id=JSON.stringify([node.lo,node.hi,node.words]);
      if(seen.has(id))continue;
      seen.add(id);
      frontier.push(node);
      if(frontier.length===240){stats.limited=true;break}
    }
  }
  stats.found=results.size;
  return {options:[...results.values()].sort((a,b)=>b.score-a.score),stats};
}
