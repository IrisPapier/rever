// SPDX-License-Identifier: AGPL-3.0-only
const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});

export async function scopedLint(text,linter) {
  const ranges=text.includes('◇')?[...segmenter.segment(text)].map(x=>({start:x.index,text:x.segment})):[{start:0,text}];
  const runs=[],issues=[];
  for(const range of ranges) {
    const run={start:range.start,end:range.start+range.text.length};
    if(!linter) run.status='unavailable';
    else if(range.text.includes('◇')) run.status='pending';
    else {
      try {
        const observations=await linter(range.text);
        const found=groupIssues(observations.map(i=>({...i,engine:'Harper'}))).flatMap(group=>group.sources);
        run.status='available';
        run.flags=found.length;
        for(const issue of found) issues.push({...issue,start:range.start+issue.start,end:range.start+issue.end,engine:'Harper'});
      } catch {run.status='error';}
    }
    runs.push(run);
  }
  const states=new Set(runs.map(r=>r.status));
  return {runs,issues,status:states.size===1?runs[0].status:'partial'};
}

// One display finding per focus span. Keep each unique underlying observation.
export function groupIssues(issues) {
  const groups=new Map();
  for(const issue of issues) {
    const key=issue.start+'-'+issue.end;
    if(!groups.has(key)) groups.set(key,{...issue,sources:[]});
    const group=groups.get(key);
    if(!group.sources.some(s=>s.engine===issue.engine && s.id===issue.id && s.kind===issue.kind && s.message===issue.message))
      group.sources.push(issue);
  }
  return [...groups.values()];
}

export function scopedAgreement(rule,text) {
  const match=/^\s*(?:I|you|he|she|it|we|they)[ \t]+(◇)[ \t]*(?:am|is|are)\b/iu.exec(text);
  const i=match?text.indexOf('◇',match.index):-1;
  return {...rule,reading:'initial subject pronoun + indicative present be',gap:i<0?null:{start:i,end:i+1}};
}
