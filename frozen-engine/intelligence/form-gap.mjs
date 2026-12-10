// SPDX-License-Identifier: AGPL-3.0-only
import {fillVerseLine} from './line-gap.mjs';
import {draftPhones} from './readings.mjs';

import {features} from '../src/engine/data/phonetic-resolver.mjs';
import {stableId,wordsOf} from './contract.mjs';
import {extractInsertion,editingSlot} from './insertion.mjs';

function hintsFor(slot,c,lexicon){
  const newline=/\r\n?|\n/;
  const lines=(slot.left+'◇'+slot.right).split(newline),i=slot.left.split(newline).length-1;
  const [left,right]=lines[i].split('◇');
  const hint={initial:c.acrostic&&!left.trim()?c.acrostic[i]?.toLowerCase():null,counts:null,rhymeWith:null};
  if([c.lineCount,c.acrostic?.length,c.rhymeScheme?.length,c.syllablesPerLine?.length].some(n=>n&&n!==lines.length)){
    return {...hint,blocked:'fixed line count',state:'empty'};
  }
  if(c.syllablesPerLine){
    const target=c.syllablesPerLine[i];
    const phones=draftPhones(c.pronunciations,w=>lexicon.pronunciationPhones(w));
    let sums=new Set([0]);
    for(const word of wordsOf(left+' '+right)){
      const ns=(phones(word.toLowerCase().replaceAll('’',"'"))??[]).map(features).filter(Boolean).map(v=>v.syllables);
      if(!ns.length)return {...hint,blocked:'missing pronunciation',unresolvedWord:word,state:'unverified'};
      sums=new Set([...sums].flatMap(base=>ns.map(n=>base+n)).filter(n=>n<target));
    }
    hint.counts=[...sums].map(n=>target-n);
    if(!hint.counts.length)return {...hint,blocked:'no positive syllable budget',state:'empty'};
  }
  if(c.rhymeScheme&&c.rhymeScheme[i]!=='.'&&!wordsOf(right).length){
    const letter=c.rhymeScheme[i].toUpperCase();
    const peer=lines.findIndex((_,j)=>j!==i&&c.rhymeScheme[j].toUpperCase()===letter);
    if(peer>=0)hint.rhymeWith=wordsOf(lines[peer]).at(-1)??null;
  }
  return hint;
}
export async function editForm({q,c,mode,studio,lexicon,sounds,masked,meaning,ask,validRow,stages,warnings}){
  const slot=editingSlot(q),draft=slot.left+'◇'+slot.right;
  const fixed=new Set(wordsOf(slot.left+' '+slot.right).map(w=>w.toLowerCase()));
  const needed=(c.requiredWords??[]).filter(w=>!fixed.has(w.toLowerCase()));
  const hint=hintsFor(slot,c,lexicon);
  stages.slot={...hint,requiredFromGap:needed,scope:'only the selected span or diamond is editable'};
  if(hint.blocked)return {rows:[],state:hint.state};
  await lexicon.prepare(['core','wordfreq']);
  if(mode!=='baseline'&&['poetry','acrostic'].includes(q.studio)){
    const result=await fillVerseLine({slot,q,c,needed,hint,lexicon,sounds,masked,meaning,ask,validRow,stages});
    if(result)return result;
  }
  let allowed=null;
  if(hint.counts||hint.rhymeWith){
    const pool=new Set();
    for(const syllables of hint.counts??[null]){
      const wf={...(syllables?{syllables}:{}),...(hint.rhymeWith?{rhymeWith:hint.rhymeWith}:{})};
      const result=await sounds.candidates(wf);
      if(result.state!=='ok')return {rows:[],state:'unverified'};
      for(const w of result.keys)pool.add(w);
      if(hint.rhymeWith)pool.add(hint.rhymeWith.toLowerCase());
    }
    allowed=[...pool];
    if(hint.rhymeWith&&hint.counts)allowed=allowed.filter(word=>hint.counts.some(syllables=>sounds.inspect(word,{rhymeWith:hint.rhymeWith,syllables}).state==='pass'));
  }else if(hint.initial){
    allowed=[...lexicon.prefixKeys(hint.initial)].sort((a,b)=>(lexicon.frequency(b)??0)-(lexicon.frequency(a)??0));
  }
  function permits(w){
    const key=w.toLowerCase();
    return (!hint.initial||key.startsWith(hint.initial))&&!(c.bannedWords??[]).some(s=>s.toLowerCase()===key)&&
      ![...(c.excludeLetters??'').toLowerCase()].some(s=>key.includes(s));
  }
  if(allowed)allowed=allowed.filter(permits);
  const needSingle=needed.length===1?needed[0]:null;
  if(needSingle)allowed=(allowed&&!allowed.includes(needSingle.toLowerCase())&&hint.rhymeWith)?[]:[needSingle];
  const words=[];
  let used=false;
  if(mode!=='baseline'&&needed.length<=1){
    try{
      const wf=hint.initial?{prefix:hint.initial}:{};
      const offered=await masked.ask('propose',{draft,wordFilters:wf,allowedWords:allowed,forbiddenLetters:c.excludeLetters??''});
      used=true;stages.modelOffered.push(...offered.map(([word])=>stableId(word)));
      for(const [key,logit,surface] of offered)words.push({word:surface??key,source:'masked-lm',logit});
    }catch(error){warnings.push({stage:'masked',message:error.message})}
  }
  if(needSingle)words.push({word:needSingle,source:'required-word'});
  if(allowed){
    for(const w of allowed.slice(0,384))words.push({word:lexicon.searchRecord(w)?.surface??w,source:'lexical-form'});
  }else if(needed.length<=1){
    const base=await studio.best({text:draft},[],null,64);
    for(const {word} of base.candidates)words.push({word,source:'best-B'});
  }
  const seen=new Set(),rows=[];
  const add=(raw,source,score)=>{
    let value=raw.trim();
    if(!value||seen.has(value.toLowerCase())||!permits(value)||value.toLowerCase()===slot.previous?.toLowerCase())return;
    if(!slot.left.trim()||/(?:[.!?]\s+|\n\s*)$/.test(slot.left))value=value[0].toUpperCase()+value.slice(1);
    const row=validRow(value,slot.left+value+slot.right,source);
    if(row){
      seen.add(value.toLowerCase());rows.push(score===undefined?row:{...row,maskLogit:score});
      if(source==='masked-lm'||source==='local-model:phrase')stages.modelAdmitted.push(row.id);
    }
  };
  if(mode!=='baseline'&&(q.studio==='slogan'||q.brief)&&!needSingle){
    const isCopy=q.studio==='slogan'&&process.env.LI_COPY_GAP!=='json';
    const wordLimit=Math.min(6,(c.maxWords??8000)-wordsOf(slot.left+' '+slot.right).length);
    const directed=Boolean(q.brief)&&process.env.LI_DIRECTION==='intent';
    const proposed=directed?await ask('intentional',{draft,brief:q.brief,minimum:1,maximum:wordLimit,initial:hint.initial,missing:needed}):
      isCopy?await ask('slogan_fills',{before:slot.left,after:slot.right,brief:q.brief,
      slotRequirements:{wordLimit},missing:needed,forbiddenLetters:c.excludeLetters}):
      await ask('form_fills',{form:q.studio,brief:q.brief??null,before:slot.left,after:slot.right,
        constraints:c,slotRequirements:{initial:hint.initial,syllableCounts:hint.counts,rhymeWith:hint.rhymeWith}});
    stages.formProposals=proposed??[];
    stages.modelOffered.push(...stages.formProposals.map(stableId));
    for(const raw of proposed??[]){
      const fill=extractInsertion(raw,draft)??raw.replace(/[.,:;!?]+$/u,'');
      if(/^[a-z]+(?:['’-][a-z]+)*(?: [a-z]+(?:['’-][a-z]+)*){0,5}$/i.test(fill))add(fill,'local-model:phrase');
    }
  }
  for(const {word,source,logit} of words)add(word,source,logit);
  if(mode!=='baseline'&&!rows.length){
    const offered=await ask('phrases',{draft,constraints:c});
    for(const p of offered??[]){
      const fill=extractInsertion(p,draft)??p;
      if(/^[a-z]+(?:['’-][a-z]+)*(?: [a-z]+(?:['’-][a-z]+)*){0,5}$/i.test(fill))add(fill,'local-model:phrase');
    }
  }
  stages.slot.lexicalPool=allowed?.length??null;
  return {rows,used};
}
