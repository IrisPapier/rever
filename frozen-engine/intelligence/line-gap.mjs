// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf,stableId} from './contract.mjs';
import {draftPhones,soundKey} from './readings.mjs';
import {features} from '../src/engine/data/phonetic-resolver.mjs';

const weak=new Set('the a an and but of to in for if on at by with that our your their her my his its as or not'.split(' '));

export async function fillVerseLine({slot,q,c,needed,hint,lexicon,sounds,masked,meaning,ask,validRow,stages}){
  const before=slot.left.split(/\r\n?|\n/),after=slot.right.split(/\r\n?|\n/);
  if(before.at(-1).trim()||after[0].trim()||before.length+after.length<3)return null;
  const other=[...before.slice(0,-1),...after.slice(1)];
  const normalized=s=>wordsOf(s).map(soundKey).join(' ');
  const fixedLines=new Set(other.map(normalized));
  const existing=new Set(other.flatMap(line=>wordsOf(line).slice(-1).map(soundKey)));
  const count=hint.counts?.[0];
  const phones=draftPhones(c.pronunciations,w=>lexicon.pronunciationPhones(w)??[]);
  const counts=w=>phones(soundKey(w)).map(features).filter(Boolean).map(r=>r.syllables);
  let endings=[];
  if(hint.rhymeWith){
    const pool=await sounds.candidates({rhymeWith:hint.rhymeWith});
    if(pool.state==='unverified')return {rows:[],state:'unverified'};
    const eligible=pool.keys.filter(w=>/^[a-z]{2,}$/.test(w)&&!existing.has(w)&&!weak.has(w)&&
      !(c.bannedWords??[]).some(b=>soundKey(b)===w)&&
      ![...c.excludeLetters??''].some(ch=>w.includes(ch.toLowerCase()))&&
      (!count||counts(w).some(n=>n<count))&&lexicon.searchRecord(w)?.surface[0]===w[0]);
    endings=[...new Set([...needed.filter(w=>eligible.includes(soundKey(w))),...eligible])].slice(0,30);
  }
  const context={brief:q.brief,linesBefore:before.slice(0,-1),linesAfter:after.slice(1),initial:hint.initial,
    syllables:count,rhymeWith:hint.rhymeWith,possibleEndWords:endings,requiredWords:needed,bannedWords:c.bannedWords,avoidLetters:c.excludeLetters};
  const offered=await ask('fill_line',context);
  if(!offered)return null;
  const rows=[],seen=new Set();
  stages.line={endings,offered:offered.length,accepted:0,endedBySearch:0};
  function accept(line,source){
    const key=normalized(line);
    if(!key||seen.has(key)||line.length>240||line.includes('◇')||/^[\d•*#-]/.test(line))return;
    seen.add(key);
    stages.modelOffered.push(stableId(line));
    const row=validRow(line,slot.left+line+slot.right,source);
    if(!row)return;
    const repeated=fixedLines.has(key);
    const sameEnd=existing.has(key.split(' ').at(-1));
    stages.modelAdmitted.push(row.id);
    rows.push({...row,lineEvidence:{repeated,sameEnd}});
  }
  for(const line of offered)accept(line,'local-model:line');
  stages.line.accepted=rows.length;
  if((process.env.LI_LINE_METHOD??'anchor')==='anchor'&&endings.length&&!rows.some(row=>!row.lineEvidence.sameEnd)){
    let end=endings[0];
    if(!needed.some(w=>soundKey(w)===soundKey(end))){
      const short=endings.filter(w=>counts(w).includes(1));
      if(short.length){
        end=short[0];
        try{
          const values=await meaning.ask('compare',{brief:[q.brief,...other].filter(Boolean).join(' '),options:short});
          const best=values.indexOf(Math.max(...values));
          if(best>=0)end=short[best];
          stages.line.semanticModel=meaning.state();
        }catch(error){stages.line.semanticUnavailable=error.message}
      }
    }
    const alternatives=await ask('end_lines',{...context,end});
    if(alternatives){
      stages.line.anchor=end;
      stages.line.anchorOffers=alternatives.length;
      for(const line of alternatives)accept(line,'local-model:anchored-line');
      offered.unshift(...alternatives);
    }
  }
  if(count&&!rows.some(row=>!row.lineEvidence.sameEnd)){
    // Use the entire proposed line as a scaffold. A shortfall can often be
    // supplied by one modifier without changing either neighboring line.
    let budget=10;
    for(const line of offered){
      if(!budget||rows.length>=16)break;
      const parts=wordsOf(line);
      if(parts.length<2)continue;
      let totals=new Set([0]);
      for(const token of parts){
        const ns=counts(token);
        totals=new Set([...totals].flatMap(k=>ns.map(n=>k+n)).filter(n=>n<count));
      }
      if(!totals.size)continue;
      const last=soundKey(parts.at(-1));
      const rhymes=!hint.rhymeWith||sounds.inspect(last,{rhymeWith:hint.rhymeWith}).state==='pass';
      const at=[parts.length-1,0,parts.length];
      for(const j of at){
        if(!budget||rows.length>=16)break;
        if(!rhymes&&j!==parts.length)continue;
        if(j===parts.length&&hint.rhymeWith&&(process.env.LI_LINE_METHOD??'anchor')==='anchor')continue;
        if(j!==0&&hint.initial&&parts[0][0].toLowerCase()!==hint.initial)continue;
        const template=[...parts];template.splice(j,0,'◇');
        const text=slot.left+template.join(' ')+'.'+slot.right;
        budget--;
        let fills;
        try{
          fills=await masked.ask('propose',{draft:text,wordFilters:j===0&&hint.initial?{prefix:hint.initial}:{},
            allowedWords:j===parts.length&&hint.rhymeWith?endings:null,forbiddenLetters:c.excludeLetters??''});
        }catch(error){stages.line.unavailable=error.message;budget=0;break}
        for(const [word] of fills){
          if(!counts(word).some(n=>totals.has(count-n))||!lexicon.searchRecord(word))continue;
          if(parts.some(w=>soundKey(w)===word))continue;
          const candidate=[...parts];candidate.splice(j,0,word);
          const raw=candidate.join(' ');
          accept(raw[0].toUpperCase()+raw.slice(1),'local-model:line+context');
          if(rows.length>=16)break;
        }
      }
    }
    stages.line.maskedQueries=10-budget;
    stages.line.maskedModel=masked.state();
  }
  if(count&&endings.length&&!rows.some(row=>!row.lineEvidence.sameEnd)){
    // Keep each proposed clause opening and look for a metrically compatible
    // last word. Keep the original line if a deliberate refrain is the only fit.
    for(const line of offered){
      const tokens=wordsOf(line);
      if(tokens.length<2)continue;
      tokens.pop();
      let sums=new Set([0]);
      for(const token of tokens){
        const ns=counts(token);
        sums=new Set([...sums].flatMap(k=>ns.map(n=>k+n)).filter(n=>n<count));
      }
      for(const end of endings){
        if(!counts(end).some(n=>sums.has(count-n)))continue;
        if(tokens.some(w=>soundKey(w)===soundKey(end)))continue;
        accept([...tokens,end].join(' '),'local-model:line+lexicon');
        if(rows.length>=32)break;
      }
      if(rows.length>=32)break;
    }
    stages.line.endedBySearch=rows.length-stages.line.accepted;
  }
  const cost=r=>Number(r.lineEvidence.repeated)*4+Number(r.lineEvidence.sameEnd)*2+Number(r.source.endsWith('lexicon'));
  rows.sort((a,b)=>cost(a)-cost(b));
  if(rows.length>1&&(rows[0].source.includes('+')||rows.length>3)){
    const options=rows.slice(0,12).map(r=>r.completed);
    const [choice]=await ask('select_stanza',{brief:q.brief??'',options})??[-1];
    if(choice>=0&&choice<options.length&&cost(rows[choice])<=cost(rows[0]))rows.unshift(...rows.splice(choice,1));
  }
  return rows.length?{rows,used:true}:null;
}
