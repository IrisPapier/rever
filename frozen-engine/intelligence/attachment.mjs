// SPDX-License-Identifier: AGPL-3.0-only
import {grammarLexicon} from '../src/product/grammar.mjs';
import {wordsOf} from './contract.mjs';

const subject=new Set('i he she we it you they'.split(' '));
const link=/\b(?:and|or|but|nor|yet|so|then)\b/i;
const dependent=/\b(?:if|as|when|while|because|although|since|though|unless|before|until|which|who|that|whenever|once)\b/i;

// A completed clause followed by a comma and another complement is one
// setting where a detached modifier is plausible. A new subject, coordination,
// or an earlier subordinate marker leaves the ordinary ranking in control.
export function supplement(lexicon,draft){
  const [left,right]=draft.split('◇');
  if(!/,\s*$/.test(left)||!/^\s+[a-z]/i.test(right))return null;
  const clause=left.slice(0,left.lastIndexOf(',')).split(/[.?!;:\n]/u).at(-1);
  const tail=right.split(/[.?!;:\n]/u)[0];
  if(!clause||clause.includes(',')||dependent.test(clause)||link.test(clause)||link.test(tail)||tail.includes(','))return null;
  const before=wordsOf(clause.toLowerCase()),after=wordsOf(tail.toLowerCase());
  if(before.length<2||before.length>24||!after.length||subject.has(after[0]))return null;
  const lookup=grammarLexicon(lexicon);
  const read=key=>lookup({key,surface:key});
  const next=read(after[0]).pos;
  if(!['ADP','DET','PRON'].some(pos=>next.has(pos))&&!['his','her','my','our','their','its','your','to'].includes(after[0]))return null;
  const verb=before.findIndex((key,i)=>i>0&&read(key).verbs.some(v=>v.morphology?.verbForm==='finite'));
  if(verb<1||!before.slice(0,verb).some(w=>subject.has(w)||read(w).nouns.length))return null;
  const echoed=new Set(before.filter(w=>read(w).pos.has('ADV')));
  function inspect(word){
    const key=word.toLowerCase();
    const {verbs,pos}=read(key);
    const participle=verbs.some(v=>v.morphology?.verbForm==='participle');
    const finite=verbs.some(v=>v.morphology?.verbForm==='finite');
    const compatible=pos.has('ADJ')||pos.has('ADV');
    const repeated=echoed.has(key);
    let adjustment=0;
    if(repeated)adjustment-=12;
    if(participle&&key.endsWith('ing'))adjustment+=4;
    else if(!compatible&&verbs.length)adjustment-=finite?8:5;
    return {participle,finite,repeated,adjustment};
  }
  return {governor:before[verb],following:after[0],inspect};
}
