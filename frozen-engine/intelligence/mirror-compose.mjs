// SPDX-License-Identifier: AGPL-3.0-only
import lower from './lowercase-members.json' with {type:'json'};
import {wordsOf} from './contract.mjs';

const ordinary=new Set(lower.lowercase);
const flip=s=>[...s].reverse().join('');
const closed=s=>s===flip(s);
const openEnding=new Set('a an the as or of my your their for with if his our by from into than and but'.split(' '));
const frameWords=new Set('please make write include including use using create compose palindrome palindromic with word words letter letters featuring containing must contains this that about around brief theme required exactly only line lines'.split(' '));

function lowerBound(items,key){
  let a=0,b=items.length;
  while(a<b){
    const m=(a+b)>>>1;
    if(items[m][0]<key)a=m+1;else b=m;
  }
  return a;
}

// Store both directions in lexical order. At each step the unmatched letters
// on the longer side are a prefix constraint on the shorter side, read inward.
function inventory(lexicon){
  const weights=new Map(),forward=[],backward=[],centres=[];
  for(const word of lexicon.candidateKeys()){
    if(!/^[a-z]{1,17}$/.test(word))continue;
    const score=lexicon.frequency(word)??0;
    if(score<2.5)continue;
    const surface=lexicon.searchRecord(word).surface;
    if(word.length===1&&word!=='i'&&word!=='a')continue;
    if(surface!==word&&word!=='i'&&!ordinary.has(word))continue;
    if(word.length===2&&score<4.8)continue;
    weights.set(word,score);
    forward.push([word,word]);backward.push([flip(word),word]);
    if(closed(word))centres.push(word);
  }
  const alphabetical=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;
  forward.sort(alphabetical);backward.sort(alphabetical);
  const common=(a,b)=>weights.get(b)-weights.get(a)||a.length-b.length;
  centres.sort(common);
  function matches(rest,onLeft){
    const list=onLeft?forward:backward;
    const choices=[];
    for(let i=1;i<rest.length;i++){
      const w=onLeft?rest.slice(0,i):flip(rest.slice(0,i));
      if(weights.has(w))choices.push(w);
    }
    const longer=[];
    for(let i=lowerBound(list,rest);i<list.length&&list[i][0].startsWith(rest);i++)longer.push(list[i][1]);
    return choices.concat(longer.sort(common).slice(0,90));
  }
  const reversible=[...weights.keys()].filter(w=>w.length>=3&&w!==flip(w)&&weights.has(flip(w))).sort(common);
  return {weights,matches,centres:centres.slice(0,30),reversible};
}

function seek(index,anchors,c){
  const banned=new Set((c.bannedWords??[]).map(w=>w.toLowerCase()));
  const excluded=new Set(c.excludeLetters?.toLowerCase());
  const cap=Math.min(9,c.maxWords??9);
  const canUse=word=>!banned.has(word)&&![...word].some(ch=>excluded.has(ch));
  const hits=new Map(),cache=new Map();
  let expanded=0;
  const weight=word=>Math.min(index.weights.get(word)??4,5)-4-(word.length<=2?.55:0);
  function emit(parts,score){
    if(parts.length>cap||parts.length<(c.minWords??1))return;
    const penalty=openEnding.has(parts.at(-1))?6:0;
    const repeated=parts.length-new Set(parts).size;
    const rating=score/parts.length-penalty-1.6*repeated-.22*Math.abs(parts.length-4);
    hits.set(parts.join(' '),rating);
  }
  const groups=anchors.length>1?[anchors,[...anchors].reverse()]:[anchors];
  let beam=groups.flatMap(words=>[
    {left:words,right:[],rest:words.join(''),addLeft:false,score:0},
    {left:[],right:words,rest:flip(words.join('')),addLeft:true,score:0}
  ]);
  for(let depth=anchors.length;depth<=cap&&beam.length;depth++){
    const next=[];
    for(const node of beam){
      const {left,right,rest,addLeft,score}=node;
      if(closed(rest))emit([...left,...right],score);
      if(depth===cap)continue;
      if(!rest){
        for(const centre of index.centres)if(canUse(centre))emit([...left,centre,...right],score+weight(centre));
        continue;
      }
      const key=(addLeft?'+':'-')+rest;
      if(!cache.has(key))cache.set(key,index.matches(rest,addLeft).filter(canUse));
      for(const w of cache.get(key)){
        expanded++;
        const piece=addLeft?w:flip(w);
        const remaining=piece.length>rest.length?piece.slice(rest.length):rest.slice(piece.length);
        const newScore=score+weight(w)-(left.includes(w)||right.includes(w)?2:0);
        const a=addLeft?[...left,w]:left,b=addLeft?right:[w,...right];
        if(c.maxChars&&[...a,...b].join(' ').length>c.maxChars)continue;
        if(closed(remaining))emit([...a,...b],newScore);
        if(depth+1<cap)next.push({left:a,right:b,rest:remaining,score:newScore,addLeft:piece.length>rest.length?!addLeft:addLeft});
      }
    }
    next.sort((a,b)=>(b.score-.18*b.rest.length)-(a.score-.18*a.rest.length));
    const visits=new Map();
    beam=[];
    for(const state of next){
      const key=(state.addLeft?'+':'-')+state.rest;
      const count=visits.get(key)??0;
      if(count>=5)continue;
      visits.set(key,count+1);
      beam.push(state);
      if(beam.length===112)break;
    }
  }
  return {hits,expanded};
}

export function mirrorComposer(lexicon){
  let index;
  return (brief,c)=>{
    index??=inventory(lexicon);
    const required=[...new Set((c.requiredWords??[]).map(w=>w.toLowerCase()))];
    const theme=[...new Set(wordsOf(brief).map(w=>w.toLowerCase()).filter(w=>w.length>=3&&!frameWords.has(w)&&lexicon.searchRecord(w)))];
    const groups=required.length?[required]:theme.slice(0,3).map(w=>[w]);
    const hits=new Map();
    let expanded=0;
    for(const anchors of groups){
      if(anchors.length>8||anchors.some(w=>!/^[a-z]+$/.test(w))||anchors.join('').length>96)continue;
      const result=seek(index,anchors,c);
      expanded+=result.expanded;
      for(const [text,score] of result.hits)hits.set(text,score);
    }
    // Keep short closed forms and different word boundaries in the shortlist.
    const sorted=[...hits].sort((a,b)=>b[1]-a[1]);
    const briefest=[...hits].sort((a,b)=>a[0].length-b[0].length||b[1]-a[1]);
    const buckets=new Map();
    for(const [text,score] of [...briefest.slice(0,48),...sorted]){
      const words=text.split(' ');
      const key=words.length+':'+words[0]+':'+words.at(-1);
      if(!buckets.has(key))buckets.set(key,new Map());
      buckets.get(key).set(text,score);
    }
    const shortlist=new Map();
    for(const [text,score] of briefest.filter(([text,score])=>score>-2&&text.split(' ').length<=5).slice(0,18))shortlist.set(text,score);
    const groupsByBoundary=[...buckets.values()].map(group=>group.entries());
    for(let n=0;n<256&&shortlist.size<256;n++){
      let done=true;
      for(const group of groupsByBoundary){
        const item=group.next();
        if(item.done)continue;
        done=false;
        shortlist.set(...item.value);
        if(shortlist.size===256)break;
      }
      if(done)break;
    }
    const options=[...shortlist].map(([text,score])=>{
      const words=text.split(' ').map(key=>{
        if(key==='i')return 'I';
        if(required.includes(key)||theme.includes(key))return lexicon.searchRecord(key)?.surface??key;
        return key;
      });
      const value=words.join(' ');
      return {value:value[0].toUpperCase()+value.slice(1),score};
    });
    return {options,reversible:index.reversible,trace:{anchors:groups,expanded,found:hits.size,inventory:index.weights.size,scope:'bounded two-sided lexical composition, up to nine words'}};
  };
}
