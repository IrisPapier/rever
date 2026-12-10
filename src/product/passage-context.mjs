// SPDX-License-Identifier: AGPL-3.0-only
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

const pack = new URL('../../data/linguistic-packs/wordnet/synsets.json.gz',import.meta.url);
const stop = new Set('a an the it its this that those these i you he she they we me them us her him his my your their our as of for and or if to so at by in into on with from is was are were be been being had has have did do does will would should could may can which who when then after before again each very some any'.split(' '));
function terms(text) {
  return new Set((text.toLowerCase().match(/[a-z]+/g) ?? []).filter(w=>w.length>1 && !stop.has(w))
    .map(w=>w.length>4 ? w.replace(/ies$/, 'y').replace(/(?<!s)s$/,'') : w));
}

// Document frequency is counted once per synset. Multiple senses of a surface
// compete by maximum evidence, so a polysemous word cannot accumulate votes.
export async function openPassageIndex() {
  const senses=Object.values(JSON.parse(gunzipSync(await readFile(pack))).data);
  const postings=new Map();
  const docs=senses.map((sense,id)=>{
    const tokens=terms([...sense.definition,...(sense.example??[]).map(e=>typeof e==='string'?e:e.text)].join(' '));
    for(const term of tokens) {
      if(!postings.has(term)) postings.set(term,[]);
      postings.get(term).push(id);
    }
    return {members:sense.members.map(s=>s.toLowerCase()),pos:sense.partOfSpeech,
      norm:1/Math.sqrt(1+tokens.size/12)};
  });
  return (left,right)=>{
    const slot=/\b(?:the|an?|their|her|his|our|my)\s+$/i.test(left)?'n':
      /\b(?:to|will|could|must|should)\s+$/i.test(left)?'v':
      /\b(?:so|very|felt|looked|remained)\s+$/i.test(left)?'a':null;
    const scores=new Map();
    for(const t of terms(left+' '+right)) {
      const ids=postings.get(t)??[];
      const weight=Math.log((1+docs.length)/(1+ids.length));
      for(const id of ids) scores.set(id,(scores.get(id)??0)+weight);
    }
    const words=new Map();
    for(const [id,raw] of scores) {
      const doc=docs[id];
      const fit=!slot||doc.pos===slot||(slot==='a'&&doc.pos==='s');
      const score=raw*doc.norm*(fit?1:0.35);
      for(const word of doc.members) {
        if(!/^[a-z]+(?:[ '-][a-z]+)*$/.test(word)) continue;
        if(score>(words.get(word)??0)) words.set(word,score);
      }
    }
    return words;
  };
}

export function propose(scores,mode) {
  const eligible=([word])=>mode==='best'?!word.includes(' '):mode==='phrase'?word.includes(' '):true;
  return [...scores].filter(eligible).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en'))
    .slice(0,64).map(([word])=>word);
}

export function contextualRank(rows,scores) {
  return rows.map(row=>{
    const passage=scores.get(row.word.toLowerCase())??0;
    return {...row,passage,baselineScore:row.score,score:row.score+0.055*passage};
  }).sort((a,b)=>b.score-a.score||a.word.localeCompare(b.word,'en'));
}
