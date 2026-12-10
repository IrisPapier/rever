// SPDX-License-Identifier: AGPL-3.0-only
// A brief is supplied by the author, never inferred from a reference answer.
// Combine two cosine comparisons with a transparent preference for earlier
// verified suggestions. Keep every lower ranked candidate and every proof.
export async function orderForDirection(rows,brief,worker,stages){
  if(rows.length<2)return rows;
  const head=rows.slice(0,20);
  const candidates=head.map(r=>r.value);
  const passages=head.map(r=>{
    const [start]=r.edit.span;
    return r.completed.slice(Math.max(0,start-300),start+r.edit.insertText.length+300);
  });
  try{
    const scores=await worker.ask('compare',{brief,options:[...candidates,...passages]});
    if(scores.length!==2*head.length||!scores.every(Number.isFinite))throw Error('misaligned similarities');
    const compared=head.map((row,i)=>{
      const lexical=scores[i],contextual=scores[head.length+i],prior=.2/Math.sqrt(i+1);
      return {...row,directionEvidence:{lexical,contextual,originalRank:i+1,prior,order:(lexical+contextual)/2+prior}};
    });
    compared.sort((a,b)=>b.directionEvidence.order-a.directionEvidence.order);
    stages.direction={model:worker.state(),status:'available',original:head.map(r=>r.id),
      ordered:compared.map(r=>r.id),scope:'suggestion and local passage similarity to explicit author direction'};
    return [...compared,...rows.slice(head.length)];
  }catch(error){
    stages.direction={status:'unavailable',message:error.message};
    return rows;
  }
}
