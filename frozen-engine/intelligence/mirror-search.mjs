// SPDX-License-Identifier: AGPL-3.0-only
// Construct a left half from the brief and literal required words. Segment its
// reversed characters with attested dictionary spellings. An overlapping
// palindromic suffix is a valid centre (e.g. the last word can be the pivot).
const reverse=text=>Array.from(text).reverse().join('');
const ascii=word=>/^[a-z]+$/i.test(word);
export function segmentMirror(text,lookup){
  const best=Array.from({length:text.length+1},()=>[]);
  best[text.length]=[{words:[],cost:0}];
  for(let i=text.length-1;i>=0;i--){
    const options=[];
    for(let end=i+1;end<=Math.min(i+24,text.length);end++){
      const key=text.slice(i,end);
      if(!best[end].length||key.length===1&&!['i','a'].includes(key))continue;
      const entry=lookup(key);
      if(!entry)continue;
      for(const tail of best[end])options.push({words:[entry.surface,...tail.words],cost:tail.cost+8-Math.min(6,entry.frequency??0)});
    }
    best[i]=options.sort((a,b)=>a.cost-b.cost).slice(0,3);
  }
  return best[0];
}
export function mirrorDrafts(required,briefWords,lookup){
  const keys=xs=>[...new Set(xs.map(w=>w.toLowerCase()))];
  const anchors=keys(required);
  if(anchors.length>8||anchors.some(w=>!ascii(w))||anchors.join('').length>96)return [];
  const theme=keys(briefWords).filter(w=>ascii(w)&&w.length>=2&&lookup(w)).slice(0,16);
  const groups=[];
  if(anchors.length){
    groups.push(anchors);
    if(anchors.length>1)groups.push([...anchors].reverse());
    for(const extra of theme.filter(w=>!anchors.includes(w)).slice(0,8)){
      groups.push([...anchors,extra],[extra,...anchors]);
    }
  }else{
    groups.push(...theme.map(w=>[w]));
    for(let i=0;i<theme.length-1;i++)groups.push(theme.slice(i,i+2));
  }
  const result=new Set(),cache=new Map();
  const find=key=>{
    if(!cache.has(key))cache.set(key,lookup(key));
    return cache.get(key);
  };
  for(const left of groups){
    const partners=[...left].reverse().map(w=>find(reverse(w))?.surface);
    if(partners.every(Boolean))result.add([...left,...partners].join(' '));
    const joined=left.join('');
    for(let overlap=joined.length;overlap>=0;overlap--){
      const suffix=joined.slice(joined.length-overlap);
      if(suffix!==reverse(suffix))continue;
      const right=reverse(joined.slice(0,joined.length-overlap));
      for(const {words} of segmentMirror(right,find))result.add([...left,...words].join(' '));
    }
  }
  return [...result];
}
