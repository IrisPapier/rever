// SPDX-License-Identifier: AGPL-3.0-only
import {grammarLexicon} from '../src/product/grammar.mjs';

const token=surface=>({surface,key:surface.toLowerCase()});
const baseForm=r=>['base','infinitive'].includes(r.morphology?.verbForm);

// Restrict this preference to directly observed infinitive frames. A "to"
// preposition reading, coordination or an intervening gap cancels the hint.
// Unknown and literary alternatives stay available in their original order.
export function slotForm(lexicon,left){
  const gov=/\b([a-z]+)[ \t]+to[ \t]+$/iu.exec(left)?.[1];
  if(!gov)return null;
  const lookup=grammarLexicon(lexicon);
  const frames=lookup(token(gov)).frames;
  const options=frames.flatMap(f=>['tran','ditran','cplxtran','intran','link'].flatMap(k=>f[k]??[]))
    .filter(pattern=>typeof pattern==='string');
  const selects=options.filter(v=>/^infcomp:subj/u.test(v));
  if(!selects.length||options.some(v=>v.includes('pphr(to,')))return null;
  const inspect=word=>lookup(token(word)).verbs;
  const fits=word=>inspect(word).some(baseForm);
  const replacements=new Map();
  function expand(words){
    const expanded=[];
    for(const word of words){
      if(!fits(word)){
        const lemmas=inspect(word).map(v=>v.lemma?.toLowerCase()).filter(w=>w&&w!==word&&/^[a-z]+$/.test(w)&&fits(w));
        for(const lemma of lemmas){
          expanded.push(lemma);
          replacements.set(word,lemma);
        }
      }
      expanded.push(word);
    }
    return [...new Set(expanded)];
  }
  function prioritize(rows){
    const preferred=[],other=[];
    for(const row of rows)(fits(row.value)?preferred:other).push(row);
    return [...preferred,...other];
  }
  return {expand,prioritize,evidence:()=>({reading:'infinitive',source:'SPECIALIST',
    governor:gov,frames:[...new Set(selects)],derived:Object.fromEntries(replacements),strength:'preference'})};
}
