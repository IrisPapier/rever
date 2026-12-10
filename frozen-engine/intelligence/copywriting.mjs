// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';

const common=new Set('a an the and or of to from in as for with at by on is be are it that this their your our invite promote encourage advertise'.split(' '));
export async function copyHints(brief,c,lexicon,meaning){
  await lexicon.prepare(['core','wordfreq']);
  const permitted=w=>{
    const key=w.toLowerCase();
    return /^[a-z]+(?:['-][a-z]+)*$/.test(key)&&key.length>1&&!common.has(key)&&
      ![...(c.excludeLetters??'').toLowerCase()].some(ch=>key.includes(ch))&&
      !(c.bannedWords??[]).some(b=>b.toLowerCase()===key);
  };
  const values=new Set(wordsOf(brief).map(s=>s.toLowerCase()).filter(permitted));
  try{
    const [found]=await meaning.ask('retrieve',{meaning:brief,mode:'hybrid',phrase:false,allowed:null});
    for(const row of found.rows){
      for(const surface of row.members){
        const w=surface.toLowerCase();
        if(permitted(w)&&lexicon.searchRecord(w)&&(lexicon.frequency(w)??0)>=2.5)values.add(w);
      }
      if(values.size>=28)break;
    }
  }catch{/* Raw brief anchors are still useful without the optional semantic catalog. */}
  return [...values].slice(0,28);
}
export function spellingGaps(value,brief,c,lexicon){
  const supplied=new Set([...wordsOf(brief),...(c.requiredWords??[])].map(w=>w.toLowerCase()));
  return wordsOf(value).filter(w=>!supplied.has(w.toLowerCase())&&!lexicon.searchRecord(w.toLowerCase()));
}
// These are revision cues, including for intentional fragments. They never
// disqualify an option that meets the author's actual hard constraints.
const openTail=new Set('a an the my your our its their his her some any each every both either neither of for from with into onto during between and but or nor because although than'.split(' '));
export function reviewCopy(row){
  const tail=wordsOf(row.value).at(-1)?.toLowerCase();
  const cues=[];
  if(openTail.has(tail))cues.push('open-ending');
  if(/[.!?]\s+[A-Za-z]+[.!?]?$/u.test(row.value))cues.push('isolated-word');
  if(row.decoding&&(!row.decoding.boundaryRank||row.decoding.maxPieceRank>128))cues.push('forced-decoding');
  return cues;
}
// Keep claims visible to the author even when an attractive option adds
// an offer not stated in the campaign brief.
function extraClaims(value,brief,expanded){
  const flags=[];
  const terms=/\b(?:free|guaranteed|certified|unlimited|discount|cheapest|complimentary|risk-free)\b|\d+\s*%/gi;
  for(const claim of value.match(terms)??[]){
    if(!brief.toLowerCase().includes(claim.toLowerCase()))flags.push(claim);
  }
  if(!expanded)return flags;
  const promises=/\b(?:no (?:fees?|cost|charge)|always|never fails?|lifetime|every day|same.day|24\/7|\d+(?:[.:]\d+)?(?:\s*(?:am|pm|hours?|days?|minutes?|years?|dollars?|a\.m\.|p\.m\.))?)\b/gi;
  for(const claim of value.match(promises)??[]){
    if(!brief.toLowerCase().includes(claim.toLowerCase()))flags.push(claim);
  }
  return [...new Set(flags)];
}
export async function orderCopy(rows,brief,c,lexicon,meaning,ask){

  if(!rows.length)return rows;
  let comparisons=null;
  if(rows.length>1)try{comparisons=await meaning.ask('compare',{brief,options:rows.map(r=>r.value)})}catch{}
  let judgments=null;
  if(ask&&rows.length>1&&rows.length<=16&&brief.length<=640&&c.maxWords<=6){
    const options=rows.map(row=>JSON.stringify({brief,value:row.value}));
    judgments=await ask('editorial',{task:'brief',options});
  }
  const ordered=rows.map((r,i)=>{
    const unknown=spellingGaps(r.value,brief,c,lexicon);
    const cosine=Number.isFinite(comparisons?.[i])?comparisons[i]:null;
    const constrainedEnding=Boolean(r.decoding&&(!r.decoding.boundaryRank||r.decoding.maxPieceRank>128));
    const briefMargin=Number.isFinite(judgments?.[i])?judgments[i]:null;
    const claims=extraClaims(r.value,brief,['specific','concept','source','paired'].includes(process.env.LI_CAMPAIGN??'paired')&&(c.maxWords??8)>6&&!c.maxChars&&!c.positions?.length&&!c.excludeLetters);
    const priority=(cosine??0)+(briefMargin===null?0:Math.tanh(briefMargin/12));
    return {...r,copyEvidence:{wordsWithoutCoreEntry:unknown,briefCosine:cosine,briefMargin,claims,constrainedEnding,review:reviewCopy(r)},priority};
  }).sort((a,b)=>{
    const first=Number(a.copyEvidence.wordsWithoutCoreEntry.length>0);
    const second=Number(b.copyEvidence.wordsWithoutCoreEntry.length>0);
    const cue=row=>Number(row.copyEvidence.review.some(reason=>reason!=='forced-decoding'));
    return Number(a.copyEvidence.claims.length>0)-Number(b.copyEvidence.claims.length>0)||first-second||cue(a)-cue(b)||Number(a.copyEvidence.constrainedEnding)-Number(b.copyEvidence.constrainedEnding)||b.priority-a.priority;
  }).map(({priority,...row})=>row);
  // Deduplicate punctuation only after proof: two versions may differ in
  // admissibility when an author uses positions or a character limit.
  const seen=new Set();
  return ordered.filter(row=>{
    const key=row.value.toLowerCase().replace(/[.!?]+$/u,'').trim();
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}

// Candidate repair is restricted to full lines and contiguous, punctuated
// clauses. Never splice unrelated model proposals or edit the author's brief.
export function copyFragments(text){
  const pieces=new Set();
  for(const line of text.split(/\r?\n/u)){
    const clean=line.trim().replace(/^\d+[.)]\s+|^[-•]\s+/u,'').trim();
    if(!clean)continue;
    const parts=clean.split(/(?<=[,;:!?.—–])\s+/u).slice(0,10);
    for(let from=0;from<parts.length;from++){
      for(let end=from+1;end<=parts.length;end++){
        const part=parts.slice(from,end).join(' ').replace(/[,;:—–]+$/u,'').trim();
        if(wordsOf(part).length<2)continue;
        const sentence=part[0].toUpperCase()+part.slice(1);
        for(const value of [sentence,sentence.replace(/[.!?]+$/u,'')]){
          if(value!==text)pieces.add(value);
        }
      }
    }
  }
  return [...pieces].slice(0,64);
}
