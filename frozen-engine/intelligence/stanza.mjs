// SPDX-License-Identifier: AGPL-3.0-only
// Repair model-generated verse only. A user's draft has a different, span-bound path.
import {features} from '../src/engine/data/phonetic-resolver.mjs';
import {draftPhones,soundKey} from './readings.mjs';
import {wordsOf} from './contract.mjs';

const weak=new Set('a an the and but or on in to from of with at by for if my our her their your his its this that is are'.split(' '));
function openings(line,target,readings){
  const terms=wordsOf(line);
  if(!target)return [{prefix:terms.slice(0,-1),remaining:null}];
  let sums=new Set([0]);
  const result=[];
  for(let i=0;i<terms.length;i++){
    const counts=readings(terms[i]).map(x=>x.syllables);
    sums=new Set([...sums].flatMap(k=>counts.map(n=>k+n)).filter(k=>k<target));
    if(!sums.size)break;
    for(const sum of sums)result.push({prefix:terms.slice(0,i+1),remaining:target-sum});
  }
  return result.filter(x=>x.remaining<=4).reverse().slice(0,3);
}

// Keep the end of the source line when a shorter interior phrase fits.
// Exact totals are checked again by the document verifier after assembly.
function shorten(terms,target,readings,add){
  const last=terms.at(-1);
  if(!last||terms.length<2)return;
  if(!target){add(terms.slice(0,-1),last,null,5);return}
  for(let width=1;width<=Math.min(4,terms.length-2);width++){
    for(let at=1;at+width<terms.length;at++){
      const prefix=[...terms.slice(0,at),...terms.slice(at+width,-1)];
      let sums=new Set([0]);
      for(const w of prefix){
        const ns=readings(w).map(r=>r.syllables);
        sums=new Set([...sums].flatMap(n=>ns.map(k=>n+k)).filter(n=>n<target));
      }
      const cleanJoin=weak.has(soundKey(terms[at-1]))&&weak.has(soundKey(terms[at+width]))?1.8:0;
      for(const sum of sums)add(prefix,last,target-sum,2.5-.48*width-cleanJoin);
    }
  }
}

function assemble(options,scheme){
  let beam=[{lines:[],groups:new Map(),ends:new Set(),score:0}];
  for(const [i,rows] of options.entries()){
    const next=[],letter=scheme[i].toUpperCase();
    for(const state of beam){
      const fixed=state.groups.get(letter);
      for(const row of rows){
        if(state.ends.has(row.end))continue;
        if(letter!=='.'&&(fixed?fixed!==row.key:[...state.groups.values()].includes(row.key)))continue;
        const groups=new Map(state.groups);
        if(letter!=='.')groups.set(letter,row.key);
        next.push({lines:[...state.lines,row.text],score:state.score+row.score,groups,ends:new Set([...state.ends,row.end])});
      }
    }
    // Keep multiple sound families available for later rhyme partners.
    next.sort((a,b)=>b.score-a.score);
    const perGroup=new Map();
    beam=[];
    for(const item of next){
      const key=[...item.groups.values()].join('/');
      const n=perGroup.get(key)??0;
      if(n>=4)continue;
      perGroup.set(key,n+1);beam.push(item);
      if(beam.length===120)break;
    }
    if(!beam.length)break;
  }
  return [...new Set(beam.map(b=>b.lines.join('\n')))].slice(0,32);
}

export async function repairStanza({draft,brief,c,lexicon,masked,trace,alternatives=[]}){
  const count=c.rhymeScheme.length;
  const sources=[draft,...alternatives].map(s=>s.split('\n')).filter(arr=>arr.length===count);
  const source=draft.split('\n').filter(s=>s.trim()).map(s=>s.replaceAll('-',' '));
  if(source.length<count||count>8)return [];
  await lexicon.prepare(['core','cmudict','wordfreq']);
  const phones=draftPhones(c.pronunciations,w=>lexicon.pronunciationPhones(w)??[]);
  const readings=w=>phones(soundKey(w)).map(features).filter(Boolean);
  const lines=[];
  let index=0;
  for(let i=0;i<count;i++){
    const required=c.acrostic?.[i].toLowerCase();
    const later=source.findIndex((s,j)=>j>=index&&j<=source.length-count+i&&s.trim()[0].toLowerCase()===required);
    if(later>=0)index=later;
    let line=source[index++];
    if(required&&line.trim()[0].toLowerCase()!==required){
      const tail=wordsOf(line).slice(1).join(' ');
      const choices=await masked.ask('propose',{draft:'◇ '+tail+'.',wordFilters:{prefix:required}});
      const match=choices.find(([w])=>readings(w).length&&lexicon.searchRecord(w));
      if(!match)return [];
      line=match[0][0].toUpperCase()+match[0].slice(1)+' '+tail;
    }
    lines.push(line);
  }
  const theme=new Set(wordsOf(brief).map(soundKey).filter(w=>!weak.has(w)&&w.length>=3));
  const required=new Set((c.requiredWords??[]).map(soundKey));
  const options=[];
  for(const [i,line] of lines.entries()){
    const target=c.syllablesPerLine?.[i],initial=c.acrostic?.[i].toLowerCase();
    const terms=wordsOf(line);
    const variants=new Map();
    function add(prefix,word,remaining,score,original){
      const end=soundKey(word);
      if(!end||weak.has(end)||end.length<2||prefix.at(-1)?.toLowerCase()===end)return;
      const all=[...prefix,word];
      if(initial&&all[0].toLowerCase()[0]!==initial)return;
      const text=original??all.join(' ');
      if(c.bannedWords?.some(b=>all.some(w=>soundKey(w)===soundKey(b))))return;
      if([...c.excludeLetters??''].some(ch=>text.toLowerCase().includes(ch.toLowerCase())))return;
      const bonus=all.reduce((sum,w)=>sum+(required.has(soundKey(w))?4:theme.has(soundKey(w))?1:0),0);
      for(const variant of readings(word)){
        if(remaining&&variant.syllables!==remaining||!variant.rhyme)continue;
        const key=variant.rhyme,id=text+'#'+key;
        const value=score+bonus-(prefix.some(w=>soundKey(w)===end)?1:0);
        if(!variants.has(id)||variants.get(id).score<value)variants.set(id,{text,key,end,score:value});
      }
    }
    for(const seed of sources){
      const tokens=wordsOf(seed[i]);
      const end=tokens.pop();
      if(!end)continue;
      if(!target)add(tokens,end,null,8,seed[i]);
      else{
        let sums=new Set([0]);
        for(const w of tokens){
          const counts=readings(w).map(r=>r.syllables);
          sums=new Set([...sums].flatMap(k=>counts.map(v=>v+k)).filter(n=>n<target));
        }
        for(const sum of sums)add(tokens,end,target-sum,8,seed[i]);
        shorten([...tokens,end],target,readings,add);
      }
    }
    shorten(terms,target,readings,add);
    for(const {prefix,remaining} of openings(line,target,readings)){
      if(!prefix.length)continue;
      const template=lines.slice();
      template[i]=prefix.join(' ')+' ◇.';
      const offers=await masked.ask('propose',{draft:template.join('\n'),limit:480,wordFilters:{},forbiddenLetters:c.excludeLetters??''});
      const prior=terms.slice(prefix.length);
      if(prior.length)add(prefix,prior[0],remaining,prior.length===1?5:1);
      for(const word of required)if(!prefix.some(w=>soundKey(w)===word))add(prefix,word,remaining,-1);
      for(const [rank,[word]] of offers.entries()){
        if(lexicon.searchRecord(word))add(prefix,word,remaining,2-Math.log1p(rank)*.6);
      }
    }
    const rows=[...variants.values()].sort((a,b)=>b.score-a.score);
    trace.push({line:i,options:rows.length,keys:new Set(rows.map(r=>r.key)).size});
    if(!rows.length)return [];
    options.push(rows);
  }
  // Discard keys that cannot occur on every line of the same rhyme class.
  const scheme=c.rhymeScheme.toUpperCase();
  const sets=options.map(rows=>new Set(rows.map(r=>r.key)));
  const feasible=options.map((rows,i)=>rows.filter(r=>scheme[i]==='.'||
    sets.every((set,j)=>scheme[i]!==scheme[j]||set.has(r.key))));
  return assemble(feasible.map(rows=>rows.slice(0,120)),scheme);
}
