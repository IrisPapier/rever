// SPDX-License-Identifier: AGPL-3.0-only
// British Council, The verb 'be', present indicative. Only the initial local pair is judged.
const presentBe = {i:'am',you:'are',he:'is',she:'is',it:'is',we:'are',they:'are'};

export function localAgreementModule({text, lexicon}) {
  const match = /^\s*(I|you|he|she|it|we|they)[ \t]+(am|is|are)(?=\s|[.!?]|$)/iu.exec(text);
  const verb = match && match[2].toLowerCase();
  const attested = verb && lexicon?.get(verb)?.analyses?.some(a=>a.lemma==='be' && a.pos.includes('AUX'));
  const available = Boolean(attested);
  const expected = available && presentBe[match[1].toLowerCase()];
  return {status:available?'available':'unknown',score:null,
    evidence:available?[{subject:match[1],verb:match[2],expected,
      state:verb===expected?'satisfied':'violated',start:match.index+match[0].length-match[2].length,end:match.index+match[0].length}]:[],
    reason:available?'Initial pronoun and present indicative be agreement only':'No supported local pair with lexical evidence',
    applicability:{status:available?'applicable':'unknown',scope:'initial-pronoun-present-be',reason:'Standard English present indicative'},
    coverage:{evaluated:Number(available),total:1,unit:'local-pair'},
    provenance:[{id:'british-council:present-be',version:'1'}],rawMetrics:[]};
}
