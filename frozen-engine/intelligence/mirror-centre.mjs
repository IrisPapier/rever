// SPDX-License-Identifier: AGPL-3.0-only
// Insert an anchor at any offset spanning the symmetry axis. Grow away from
// the centre to the end of an attested word, then mirror and segment the
// overhang on the other side. Both words can cross mirror boundaries.
import {palindromeKey} from '../src/engine/data/federated-lexicon.mjs';
import {segmentMirror} from './mirror-search.mjs';
const rev=s=>[...s].reverse().join('');
const mirror=s=>s===rev(s);
function lowerBound(list,x){
  let lo=0,hi=list.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(list[mid][0]<x)lo=mid+1;else hi=mid}
  return lo;
}
const project=s=>s.toLowerCase();
function quality(word){
  const surface=word.surface;
  if(surface.length===1&&!/^[ai]$/i.test(surface))return -10;
  return Math.min(5,word.freq)-(/^[A-Z]{2,}$/.test(surface)?5:/^[A-Z]/.test(surface)&&surface!=='I'?1:0)
    -(surface.length<=2?.6:0);
}
export function centreBranches(anchors,index,{budget=24000,limit=64}={}){
  const words=[...new Set(anchors.map(project))];
  const hits=new Map(),stats={visits:0,budget,limited:false,anchors:words,paths:0};
  if(!words.length||words.length>6||words.some(w=>!/^[a-z]+$/.test(w))||words.join('').length>72)return {rows:[],stats};
  const cache=new Map();
  const paths=s=>{
    if(!cache.has(s)){
      const parts=segmentMirror(s,k=>{
        const item=index.exact.get(k)?.find(w=>/^[a-z]+$/i.test(w.surface)&&quality(w)>=1.7);
        return item&&{surface:item.surface,frequency:quality(item)};
      });
      cache.set(s,parts);
    }
    return cache.get(s);
  };
  const emit=(value,cost)=>{
    if(!mirror(palindromeKey(value)))throw Error('centre invariant');
    stats.paths++;
    const tokens=value.toLowerCase().split(' ');
    const duplicates=tokens.length-new Set(tokens).size;
    const rating=3-cost/Math.max(1,tokens.length-words.length)-duplicates-0.2*tokens.length;
    hits.set(value,Math.max(hits.get(value)??-Infinity,rating));
  };
  for(const group of words.length>1?[words,[...words].reverse()]:[words]){
    for(const toRight of [true,false]){
      const needle=toRight?group.join(''):rev(group.join(''));
      const list=toRight?index.forward:index.backward;
      const mid=group.map(w=>index.exact.get(w)?.find(v=>project(v.surface)===w)?.surface??w).join(' ');
      for(let cut=1;cut<=needle.length;cut++){
        if(!mirror(needle.slice(cut)))continue;
        const need=rev(needle.slice(0,cut));
        const first=lowerBound(list,need);
        for(let i=first;i<list.length&&list[i][0].startsWith(need);i++){
          if(stats.visits>=budget){stats.limited=true;break}
          stats.visits++;
          const [letters,row]=list[i];
          if(quality(row)<1.7||letters.length>18||!/^[a-z]+$/i.test(row.surface))continue;
          const extra=letters.slice(need.length);
          for(const path of paths(toRight?rev(extra):extra)){
            const value=(toRight?[...path.words,mid,row.surface]:[row.surface,mid,...path.words]).join(' ');
            emit(value,path.cost+8-quality(row));
          }
        }
      }
    }
  }
  stats.found=hits.size;
  return {rows:[...hits].sort((a,b)=>b[1]-a[1]).slice(0,limit).map(([value,score])=>({value,score})),stats};
}
