// SPDX-License-Identifier: AGPL-3.0-only
import {draftPhones,attribution,soundKey} from './readings.mjs';
import {features} from '../src/engine/data/phonetic-resolver.mjs';

export const hasSound=filters=>Boolean(filters.rhymeWith||filters.syllables);
export function soundSearch(lexicon){
  const base=word=>lexicon.pronunciationPhones(word)??[];
  const readings=(word,entries)=>draftPhones(entries,base)(soundKey(word)).map(features).filter(Boolean);
  function inspect(word,filters,entries){
    const variants=readings(word,entries);
    const target=filters.rhymeWith?readings(filters.rhymeWith,entries):[];
    const keys=new Set(target.map(v=>v.rhyme).filter(Boolean));
    const countMatches=variants.filter(v=>!filters.syllables||v.syllables===filters.syllables);
    const matches=countMatches.filter(v=>!filters.rhymeWith||keys.has(v.rhyme));
    const uncertain=!variants.length||filters.rhymeWith&&countMatches.length&&(!keys.size||countMatches.some(v=>!v.rhyme));
    return {state:matches.length?'pass':uncertain?'unverified':'fail',...attribution(entries,[word,filters.rhymeWith].filter(Boolean)),matches,
      ...(filters.rhymeWith?{anchor:filters.rhymeWith,anchorReadings:target}:{})};
  }
  let index;
  function build(){
    if(index)return;
    const rhymes=new Map(),counts=new Map();
    function add(map,key,word){
      let bucket=map.get(key);
      if(!bucket)map.set(key,bucket=[]);
      bucket.push(word);
    }
    for(const word of lexicon.candidateKeys()){
      const variants=readings(word);
      for(const rhyme of new Set(variants.map(v=>v.rhyme).filter(Boolean)))add(rhymes,rhyme,word);
      for(const count of new Set(variants.map(v=>v.syllables)))add(counts,count,word);
    }
    index={rhymes,counts};
  }
  async function candidates(filters,entries){
    await lexicon.prepare(['core','cmudict','wordfreq']);
    const keys=new Set();
    const anchor=filters.rhymeWith && soundKey(filters.rhymeWith);
    const rhymes=anchor?readings(anchor,entries).map(v=>v.rhyme).filter(Boolean):[];
    if(anchor&&!rhymes.length)return {state:'unverified',keys:[]};
    build();
    if(anchor){
      for(const rhyme of rhymes)for(const w of index.rhymes.get(rhyme)??[])if(w!==anchor)keys.add(w);
    }else for(const w of index.counts.get(filters.syllables)??[])keys.add(w);
    // Change only the affected dictionary entries. Each request keeps its own map.
    for(const key of Object.keys(entries??{})){
      keys.delete(key);
      if(key!==anchor && lexicon.searchRecord(key) && inspect(key,filters,entries).state==='pass')keys.add(key);
    }
    const ordered=[...keys].sort((a,b)=>(lexicon.frequency(b)??0)-(lexicon.frequency(a)??0)||a.localeCompare(b,'en'));
    return {state:'ok',keys:ordered};
  }
  return entries=>({
    inspect:(word,filters)=>inspect(word,filters,entries),
    candidates:filters=>candidates(filters,entries)
  });
}
