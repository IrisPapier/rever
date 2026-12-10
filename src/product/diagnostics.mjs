// SPDX-License-Identifier: AGPL-3.0-only
import {defineProfile, VERSION, DIMENSIONS, tokenize} from '../engine/evaluation/index.mjs';
import {localAgreementModule} from '../engine/evaluation/local-agreement.mjs';
import {evaluateVapsRule} from '../engine/evaluation/vaps.mjs';

const profile = (id, task, modules) => defineProfile({id, task, modules, version:VERSION, combination:'none'});
export const productProfiles = {
  writing:profile('writing-diagnostics','English writing evidence',DIMENSIONS),
  palindrome:profile('palindrome-diagnostics','English draft evidence with independent mirror constraints',DIMENSIONS)
};

export function structureModule(context) {
  const result = localAgreementModule(context);
  const pair = result.evidence[0];
  const pending = /^\s*(I|you|he|she|it|we|they)[ \t]+◇[ \t]*(am|is|are)(?=\s|[.!?]|$)/iu.test(context.text);
  const rule = evaluateVapsRule({id:'initial-pronoun-present-be',
    alternatives:pair ? [pair.state==='satisfied'] : [],
    exhaustive:Boolean(pair), gapCanRepair:pending, evidence:pair ? [pair] : []});
  return {...result, status:pending ? 'pending' : result.status,
    evidence:[rule],
    reason:pending ? 'The gap may change how the initial subject attaches.' : result.reason};
}

export function frequencyModule({tokens, lexicon}) {
  const values = tokens.map(({surface,start,end}) => ({surface,start,end,zipf:lexicon.frequency(surface)}));
  const known = values.filter(e => e.zipf !== null);
  return {status:known.length ? 'available' : 'unknown', score:null,
    evidence:values, reason:'Exact wordfreq Zipf observations for supported tokens.',
    applicability:{status:'applicable',scope:'ascii-english-words',reason:'Exact unigrams'},
    coverage:{evaluated:known.length,total:values.length,unit:'tokens'},
    provenance:[{id:'wordfreq',version:'912caf64b657478d1dff1138efdc078947d54bb1'}],
    rawMetrics:known.length ? [{id:'mean-observed-zipf',value:known.reduce((sum,e)=>sum+e.zipf,0)/known.length,unit:'zipf',direction:'higher'}] : []};
}

const letters = text => text.replace(/[^a-z]/gi,'').toLowerCase();
export function mirrorConstraint(text) {
  const normalized = letters(text);
  const partial = text.includes('◇');
  const status = partial || !normalized ? 'unknown' :
    normalized === [...normalized].reverse().join('') ? 'pass' : 'fail';
  return {id:'palindrome',strength:'hard',status, evidence:{projection:'ASCII letters',letters:normalized.length}};
}

export function initialAgreement(text, lexicon) {
  const [rule] = structureModule({text, lexicon,stage:'complete'}).evidence;
  return rule.state;
}

export function replacementSuggestions(text, candidateKeys) {
  const key = text.toLowerCase();
  // One edit, including adjoining letter swaps. Keep it within the spelling inventory.
  const attempts = new Set();
  for (let i=0; i<=key.length; i++) {
    const before = key.slice(0,i);
    const rest = key.slice(i+1);
    if (i<key.length) attempts.add(before+rest);
    if (i+1<key.length) attempts.add(before+key[i+1]+key[i]+key.slice(i+2));
    for (const c of 'abcdefghijklmnopqrstuvwxyz') {
      attempts.add(before+c+key.slice(i));
      if (i<key.length) attempts.add(before+c+rest);
    }
  }
  attempts.delete(key);
  return [...attempts].filter(candidateKeys);
}

export function spellingEvidence(text, lexicon) {
  return tokenize(text).filter(({surface,start}) => /^[a-z]+$/i.test(surface) &&
    (start===0 || surface===surface.toLowerCase()) && !lexicon.searchRecord(surface)).map(token => ({
      ...token,
      suggestions:replacementSuggestions(token.surface,w=>Boolean(lexicon.searchRecord(w)))
        .map(w=>({word:w,zipf:lexicon.frequency(w)}))
        .sort((a,b)=>(b.zipf??0)-(a.zipf??0) || a.word.localeCompare(b.word)).slice(0,5).map(x=>x.word)
    }));
}
