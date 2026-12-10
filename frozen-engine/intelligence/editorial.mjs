// SPDX-License-Identifier: AGPL-3.0-only
import {supplement} from './attachment.mjs';
// A local model can order candidates only after the declared constraints
// and the exact edit anchors have been checked. No draft is rewritten here.
export async function reviewInsertions(rows,draft,ask,stages,lexicon){
  if(rows.length<2||process.env.LI_REVIEW==='off')return rows;
  const [left,right]=draft.split('◇');
  if(!right||left.includes('[[')||right.includes('[['))return rows;
  const hint=supplement(lexicon,draft);
  if(!hint)return rows;
  const head=rows.slice(0,12);
  const before=left.slice(-260),after=right.slice(0,260);
  const options=head.map(row=>before+'[['+row.edit.insertText+']]'+after);
  const scores=await ask('editorial',{task:'insertion',options});
  const reviewed=scores?.length===head.length&&scores.every(Number.isFinite);
  const ranked=head.map((row,i)=>{
    const margin=reviewed?scores[i]:null;
    const originalRank=i+1;
    const prior=8/Math.sqrt(originalRank);
    const form=hint.inspect(row.value);
    const preference=(margin??0)+prior+form.adjustment;
    return {...row,reviewEvidence:{margin,originalRank,preference,form,scope:'local insertion'}};
  });
  ranked.sort((a,b)=>b.reviewEvidence.preference-a.reviewEvidence.preference);
  stages.readingReview={governor:hint.governor,following:hint.following,input:head.map(r=>r.id),output:ranked.map(r=>r.id),margins:scores,
    scope:[left.length-before.length,left.length+1+after.length],unit:'UTF-16 [start,end) in gapped draft'};
  return [...ranked,...rows.slice(head.length)];
}
