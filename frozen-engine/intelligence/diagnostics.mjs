// SPDX-License-Identifier: AGPL-3.0-only
export function evidenceFor(check,text){
  const observed=check.issues.flatMap(group=>group.sources.map(source=>{
    const isHarper=source.engine==='Harper';
    const range=isHarper&&check.harperRuns?.find(s=>s.start<=source.start&&s.end>=source.end);
    const scope=source.evidence?.scope??(Number.isInteger(source.from)&&Number.isInteger(source.to)?[source.from,source.to]:range?[range.start,range.end]:null);
    return {span:[source.start,source.end],source:source.engine,rule:source.evidence?.rule??source.id??source.kind,
      scope,status:source.interpretation?'ambiguous':'finding',suggestions:source.suggestions??[]};
  }));
  function state(s,source,lo=0,hi=text.length){
    if(s==='available')return observed.some(x=>x.source===source&&x.span[0]>=lo&&x.span[1]<=hi)?'findings':'no-issue';
    if(!s||s==='unavailable')return 'skipped';
    if(['error','busy','startup-timeout','request-timeout'].includes(s))return 'failed';
    return s;
  }
  return {observed,runs:[
    {source:'Rêver',scope:[0,text.length],status:state('available','Rêver')},
    ...(check.harperRuns??[]).map(r=>({source:'Harper',scope:[r.start,r.end],status:state(r.status,'Harper',r.start,r.end)})),
    {source:'spaCy',scope:null,status:state(check.subjectParser,'spaCy')},
    {source:'LanguageTool',scope:null,status:state(check.formChecker,'LanguageTool')}
  ]};
}
