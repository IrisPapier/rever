// SPDX-License-Identifier: AGPL-3.0-only
import {grammarLexicon} from '../src/product/grammar.mjs';
import {wordsOf} from './contract.mjs';
const reverse=s=>[...s].reverse().join('');
const mirror=s=>s===reverse(s);
const closedClass=new Set('a an the my our his her its their your those this these that some no any all one each'.split(' '));
const pronoun=new Set('i you we they he she it'.split(' '));
const preps=new Set('at by across after against around among before behind below between beyond beside down for from in into of off on out over past through to under up with'.split(' '));

// Find palindromic connectors as a property of the lexicon and possible
// grammatical readings. No particular phrase or outer pair is prescribed.
export function createFrames(lexicon){
  const lookup=grammarLexicon(lexicon);
  const cache=new Map();
  function entry(w){
    if(cache.has(w))return cache.get(w);
    const r=lookup({key:w,surface:w});
    const plural=r.nouns.some(n=>n.morphology?.number==='plural');
    const base=r.verbs.some(v=>['base','infinitive'].includes(v.morphology?.verbForm));
    const past=r.verbs.some(v=>v.morphology?.tense==='past');
    const third=r.verbs.some(v=>v.morphology?.person==='third'&&v.morphology?.tense==='present');
    const item={w,plural,base,past,third,noun:r.pos.has('NOUN'),adj:r.pos.has('ADJ'),adv:r.pos.has('ADV'),verb:r.pos.has('VERB')};
    cache.set(w,item);
    return item;
  }
  const connectors=[];
  const add=(left,right,type)=>{
    if(mirror(left+right))connectors.push({value:left+' '+right,type});
  };
  for(const a of preps)for(const b of closedClass)add(a,b,'prep-det');
  const adverbs=[];
  const pivots=[];
  for(const word of lexicon.candidateKeys()){
    if(word.length<2||word.length>10||!(/^[a-z]+$/).test(word)||lexicon.frequency(word)<3.6||
       lexicon.searchRecord(word).surface!==word)continue;
    if(mirror(word)&&word.length>=3&&new Set(word).size>1)pivots.push(entry(word));
    if(lexicon.frequency(word)>=5.1&&entry(word).adv)adverbs.push(word);
  }
  for(const a of adverbs)for(const b of adverbs)if(a!==b)add(a,b,'adv-adv');
  for(const a of pronoun)for(const b of adverbs)add(a,b,'pron-adv');
  return {connectors,pivots,expand(options){
    const rows=new Map();
    const add=(left,centre,right,pattern)=>{
      const value=[left,centre,right].join(' ');
      if(!rows.has(value))rows.set(value,{value,pattern});
    };
    for(const option of options){
      const words=wordsOf(option.value.toLowerCase());
      if(words.length!==2||words[0]!==reverse(words[1])||words[0]===words[1]||words.some(w=>w.length<2))continue;
      const [a,b]=words.map(entry);
      const first=option.value.split(' ')[0];
      for(const pivot of pivots){
        const {w}=pivot;
        if(words.includes(w)||closedClass.has(w)||pronoun.has(w))continue;
        if(a.noun&&b.noun&&(pivot.past||(a.plural?pivot.base:pivot.third)))add(first,w,b.w,'noun-verb-noun');
        if(a.noun&&b.adj&&pivot.adv)add(first,w,b.w,'noun-adv-adj');
        if(a.base&&b.noun&&pivot.adj)add(first,w,b.w,'verb-adj-noun');
      }
      for(const pivot of connectors){
        const {value,type}=pivot;
        if(type==='prep-det'&&(a.base||a.noun||a.adj)&&b.noun)add(first,value,b.w,type);
        if(type==='adv-adv'&&a.noun&&(a.plural&&b.base||b.past||b.third&&!a.plural))add(first,value,b.w,type);
        if(type==='pron-adv'&&a.noun&&(b.past||b.base))add(first,value,b.w,type);
      }
    }
    return [...rows.values()].filter(r=>{
      const [a,b,c,d]=r.value.toLowerCase().split(' ');
      if(r.pattern==='prep-det')return c!=='a'||(!entry(d).plural&&!/^[aeiou]/.test(d));
      if(r.pattern==='adv-adv')return b.length>=4&&c.length>=4;
      return r.pattern==='noun-verb-noun'&&b.length>=3&&entry(a).plural;
    }).sort((a,b)=>Number(b.pattern==='prep-det')-Number(a.pattern==='prep-det'));
  }};
}
