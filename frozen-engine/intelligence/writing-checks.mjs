// SPDX-License-Identifier: AGPL-3.0-only
import {AsyncLocalStorage} from 'node:async_hooks';
import {groupIssues} from '../src/product/scoped-diagnostics.mjs';

// One response includes both the issue list and the Writing evidence tree.
// Share identical external checks only during this invocation. The caller adds
// scoped matches to the form array, so it must receive a private clone.
const scopes=new AsyncLocalStorage();
export function scopedProvider(name,provider){
  if(!provider)return null;
  return async (text,...options)=>{
    const scope=scopes.getStore();
    if(!scope)return provider(text,...options);
    const cache=scope.cache.get(name)??new Map();
    scope.cache.set(name,cache);
    const calls=scope.calls[name]??={requested:0,executed:0};
    calls.requested++;
    if(!cache.has(text)){
      calls.executed++;
      cache.set(text,Promise.resolve().then(()=>provider(text,...options)));
    }
    return structuredClone(await cache.get(text));
  };
}
const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});

async function recoverCompleteSentences(check,text,lint){
  if(!lint||!text.includes('◇'))return;
  const ranges=[],newIssues=[];
  for(const run of check.harperRuns??[]){
    if(run.status!=='pending'){
      ranges.push(run);
      continue;
    }
    const raw=text.slice(run.start,run.end);
    const probe=raw.replaceAll('◇','X');
    for(const {index,segment} of segmenter.segment(probe)){
      const start=run.start+index,end=start+segment.length;
      const slice=text.slice(start,end);
      if(slice.includes('◇')){
        ranges.push({start,end,status:'pending'});
        continue;
      }
      try{
        const found=await lint(slice);
        for(const issue of found)newIssues.push({...issue,start:start+issue.start,end:start+issue.end,engine:'Harper'});
        ranges.push({start,end,status:'available',flags:found.length});
      }catch{ranges.push({start,end,status:'error'})}
    }
  }
  check.harperRuns=ranges;
  const states=new Set(ranges.map(r=>r.status));
  if(states.size>1)check.harper='partial';
  if(newIssues.length)check.issues=groupIssues([...check.issues.flatMap(g=>g.sources),...newIssues]);
}

// The upstream relative/PP check has already established exactly one noun
// number and a mismatching auxiliary. Preserve its advisory reading and tense.
const counterpart=new Map([['is','are'],['was','were'],['does','do'],['has','have']]
  .flatMap(([one,many])=>[[one,many],[many,one]]));
function agreementOption(group,source){
  if(group.id!=='embedded-subject-agreement'||group.source!==source)return null;
  const raw=source.toLowerCase();
  const key=raw.replace(/n['’]t$/u,'');
  const other=counterpart.get(key);
  if(!other)return null;
  const alt=other+source.slice(key.length);
  return source===source.toUpperCase()?alt.toUpperCase():alt;
}

export function presentIssues(check,text){
  const seen=new Map(check.spelling.map(word=>[word.start+'-'+word.end,word]));
  return check.issues.map(group=>{
    const {start,end}=group;
    const source=text.slice(start,end);
    const observations=group.sources.slice();
    const spelling=seen.get(start+'-'+end);
    if(spelling&&spelling.surface===source){
      observations.push({engine:'Lexicon',kind:'Spelling',id:'unlisted-form',source,start,end,
        suggestions:spelling.suggestions,interpretation:'one edit from a listed form'});
    }
    const options=new Map();
    for(const issue of observations){
      if(issue.source!==source||issue.start!==start||issue.end!==end)continue;
      for(const value of issue.suggestions??[]){
        if(typeof value!=='string'||value===source)continue;
        if(!options.has(value))options.set(value,new Set());
        options.get(value).add(issue.engine);
      }
    }
    const conditional=agreementOption(group,source);
    if(!options.size&&conditional)options.set(conditional,new Set(['Rêver · conditional agreement']));
    const alternatives=[...options].map(([value,engines])=>({value,sources:[...engines]}));
    return {...group,span:[start,end],sources:observations,alternatives,suggestions:[...options.keys()],
      message:group.message||observations.find(s=>s.message)?.message};
  }).sort((a,b)=>a.start-b.start||a.end-b.end);
}

export async function writingChecks(studio,q,lint){
  const calls={};
  return scopes.run({cache:new Map(),calls},async()=>{
    const check=await studio.check(q);
    await recoverCompleteSentences(check,q.text,lint);
    check.issues=presentIssues(check,q.text);
    // The evaluator freezes its tree. Work on a response-local copy.
    const writing=q.profile==='writing'?structuredClone(await studio.evaluate(q)):null;
    if(writing?.modules?.structural){
      const module=writing.modules.structural;
      const auxiliary=module.evidence.filter(item=>!item.sources&&item.observation!=='lint-runs');
      module.evidence=[...auxiliary,...check.issues,{observation:'lint-runs',runs:check.harperRuns}];
      module.reason='Bounded grammar rules; Harper '+check.harper+'.';
      if(check.harperRuns.some(r=>r.status==='available')&&!module.provenance.some(p=>p.id==='harper.js')){
        module.provenance=[...module.provenance,{id:'harper.js',version:'3.2.0'}];
      }
    }
    return {check,writing,calls};
  });
}
