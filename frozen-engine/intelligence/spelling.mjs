// SPDX-License-Identifier: AGPL-3.0-only
import {replacementSuggestions} from '../src/product/diagnostics.mjs';
const clean=w=>w.normalize('NFC').replace(/[’‘ʼ]/gu,"'").replace(/[‐‑‒–—]/gu,'-');
const fold=w=>clean(w).toLowerCase();

function closeVariants(word){
  const forms=new Set();
  const pairs=[[/our(s?)$/,'or$1'],[/or(s?)$/,'our$1'],[/ise(d|s|r)?$/,'ize$1'],[/ize(d|s|r)?$/,'ise$1'],
    [/isation(s?)$/,'ization$1'],[/ization(s?)$/,'isation$1'],[/re(s?)$/,'er$1'],[/er(s?)$/,'re$1'],
    [/ll(ed|ing)$/,'l$1'],[/l(ed|ing)$/,'ll$1'],[/ence$/,'ense'],[/ense$/,'ence']];
  for(const [a,b] of pairs)if(a.test(word))forms.add(word.replace(a,b));
  return forms;
}

// A bounded optimal-string-alignment search. Restrict this fallback to
// otherwise empty searches so exact forms and closer hits keep their order.
export function withinTwo(a,b,i=0,j=0,budget=2){
  if(Math.abs(a.length-i-(b.length-j))>budget)return false;
  while(i<a.length&&j<b.length&&a[i]===b[j]){i++;j++}
  if(i===a.length||j===b.length)return true;
  if(!budget)return false;
  return withinTwo(a,b,i+1,j+1,budget-1)||
    (a[i]===b[j+1]&&a[i+1]===b[j]&&withinTwo(a,b,i+2,j+2,budget-1))||
    withinTwo(a,b,i+1,j,budget-1)||withinTwo(a,b,i,j+1,budget-1);
}

export async function dictionaryExtras(entry,studio,lexicon){
  await lexicon.load('core');
  const query=clean(entry.key),key=fold(query);
  const record=lexicon.get(query);
  const exact=(record?.analyses??[]).some(a=>clean(a.surface)===query);
  const listed=Boolean(entry.readings.length||entry.senses.length||entry.usage.length||entry.grammar.length||entry.spelling);
  const match=exact?'exact':listed?'normalized':entry.phonetics?.length?'pronunciation-only':'unlisted';
  const coverageBySource=record?.coverage??{};
  const candidates=new Map();
  const add=(value,reason,weight)=>{
    if(!value||value===query||candidates.has(value)||value.length>80)return;
    candidates.set(value,{value,reason,weight,zipf:lexicon.frequency(value)??0});
  };
  for(const r of record?.analyses??[]){
    if(fold(r.surface)===key&&r.surface!==query&&(!exact||!entry.senses.length))add(r.surface,'case variant',5);
    if(r.lemma&&fold(r.lemma)!==key&&fold(r.surface)===key&&lexicon.searchRecord(r.lemma))add(r.lemma,'source lemma',6);
  }
  if(/^[a-z]+(?:[' -][a-z]+)*$/.test(key)&&key.length<=48){
    for(const proposal of closeVariants(key)){
      const spelling=lexicon.searchRecord(proposal)?.surface;
      if(spelling)add(spelling,'similar spelling',3);
    }
    const unbroken=key.replace(/[ -]/g,'');
    if(unbroken!==key)add(lexicon.searchRecord(unbroken)?.surface,'spacing variant',5);
    if(!entry.senses.length){
      for(let i=1;i<unbroken.length;i++)add(lexicon.searchRecord(unbroken.slice(0,i)+'-'+unbroken.slice(i))?.surface,'hyphen variant',4);
    }
    if(!listed&&key.length>1){
      for(const k of replacementSuggestions(key,k=>Boolean(lexicon.searchRecord(k)))){
        const word=lexicon.searchRecord(k).surface;
        const swaps=k.length===key.length&&[...k].some((_,i)=>k===key.slice(0,i)+key[i+1]+key[i]+key.slice(i+2));
        add(word,swaps?'adjacent letters swapped':'one edit',swaps?2:1);
      }
    }
  }
  if(!listed&&!candidates.size&&/^[a-z]{6,24}$/.test(key)){
    for(const other of lexicon.candidateKeys()){
      if(Math.abs(other.length-key.length)>2||!withinTwo(key,other)||!/^[a-z]+$/.test(other))continue;
      add(lexicon.searchRecord(other)?.surface,'two spelling edits',0);
    }
  }
  const sorted=[...candidates.values()].sort((a,b)=>(b.weight+b.zipf*.45)-(a.weight+a.zipf*.45)||a.value.localeCompare(b.value,'en'));
  const suggestions=[];
  for(const {value,reason} of sorted.slice(0,6)){
    const alternative=await studio.dictionary({text:value});
    if(alternative.coverage==='unlisted')continue;
    const s=alternative.senses[0];
    suggestions.push({value,reason,coverage:alternative.coverage,pos:[...new Set(alternative.readings.map(r=>r.pos))],
      sense:s?{definition:s.definition,source:s.source,id:s.id,viaLemma:s.viaLemma??null}:null});
  }
  return {match,coverageBySource,suggestions};
}
