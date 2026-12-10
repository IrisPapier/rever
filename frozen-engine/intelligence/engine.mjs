// SPDX-License-Identifier: AGPL-3.0-only
import {exploration,verseDirection} from './explore.mjs';
import {findExpression,fitPhrases} from './expression.mjs';
import {grammarLexicon} from '../src/product/grammar.mjs';
import {reviewInsertions} from './editorial.mjs';
import {locateForm} from './form-locations.mjs';
import {buildOuterIndex,enrichJoint} from './outer-index.mjs';
import {projectClauses} from './mirror-project.mjs';
import {clauseSearch} from './mirror-clause.mjs';
import {axisReadings} from './axis.mjs';
import {mirrorComposer} from './mirror-compose.mjs';
import {orderForDirection} from './direction.mjs';
import {guidedWord} from './guided.mjs';
import {writingChecks,scopedProvider} from './writing-checks.mjs';
import {senseChoice,glossMatch,senseAlternatives} from './sense-choice.mjs';
import {dictionaryExtras} from './spelling.mjs';
import {browseSettings,browseWords,wordRecord,summarize} from './word-browser.mjs';
import {findEligibleWords} from './inventory.mjs';
import {createFormWorker} from './local-forms.mjs';
import {repairStanza} from './stanza.mjs';
import {comparePassages} from './compare.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createStudio,InputError,writingSlot,wordConstraints} from '../src/product/studio.mjs';
import {openExternalLexicon} from '../src/engine/data/load-external-node.mjs';
import {createConstraintPlan,createSearchCandidate} from '../src/engine/constraints/interfaces.mjs';
import {openHarper} from '../src/product/harper.mjs';
import {openSubjectParser} from '../src/product/subject-parser.mjs';
import {openFormChecker,nounAgreementRules} from '../src/product/offline-forms.mjs';
import {verify,constraints,filters,fields,stableId,studios,textFields,wordFields,wordsOf} from './contract.mjs';
import {evidenceFor} from './diagnostics.mjs';
import {extractInsertion,editingSlot,narrowSelection,selectedEdit} from './insertion.mjs';
import {openMeaning,meaningCandidates} from './meaning.mjs';
import {imageSearch,subjectWords} from './mirror-images.mjs';
import {instructionFrom} from './sign-copy.mjs';
import {posterReview,condensedReview,headlineFeatures,heldNotice,supplementalDraft} from './campaign.mjs';
import {copyHints,reviewCopy,orderCopy,spellingGaps,copyFragments} from './copywriting.mjs';
import {feasibility} from './feasibility.mjs';
import {editForm} from './form-gap.mjs';
import {lineFragments} from './verse-form.mjs';
import {hasSound,soundSearch} from './sound-search.mjs';
import {mirrorPreferences,orderMirrors} from './mirror-review.mjs';
import {createFrames} from './mirror-frames.mjs';
import {centreBranches} from './mirror-centre.mjs';
import {observedRecommend} from './route-evidence.mjs';
import {amendFeasibility} from './joint-proof.mjs';
import {jointMirror} from './joint-mirror.mjs';
import {mirrorGap} from './mirror-gap.mjs';
import {mirrorDrafts} from './mirror-search.mjs';
import {modelWorker} from './worker.mjs';

const relative=p=>fileURLToPath(new URL(p,import.meta.url));
const profile=process.env.LI_PROFILE??'standard';
const pinned=JSON.parse(readFileSync(new URL('./models.json',import.meta.url)))[profile];
if(!pinned||!['compact','standard'].includes(profile))throw Error('unknown model profile');
const {revision:rev,id}=pinned;
const privateWeights=relative('../.runs/models/'+rev);
const labWeights=relative('../../rever-best-local-lab/weights');
const defaultWeights=process.env.LI_MODEL_DIR??(profile==='compact'&&!existsSync(privateWeights)?labWeights:privateWeights);
const ids=words=>words.map(stableId);
const collector=new AsyncLocalStorage();
const isText=(s,limit)=>typeof s==='string'&&s.trim().length>0&&s.length<=limit;
const err=msg=>{throw new InputError(msg)};
function mapTrace(t){
  const spellings=new Map(t.hard.map(w=>[w.toLowerCase(),w]));
  return {sources:Object.fromEntries(Object.entries(t.sources).map(([k,v])=>[k,ids(v.map(w=>spellings.get(w.toLowerCase())??w))])),hardAccepted:ids(t.hard),
    excluded:t.excluded.map(([w,reasons])=>({id:stableId(w),reasons})),ranking:ids(t.ranking)};
}
export async function openEngine(){
  // The server owns one worker family per process. Do not inherit experimental
  // campaign and mirror flags from a previous research shell.
  Object.assign(process.env,{LI_MESSAGE:'context',LI_READING:'directed',LI_DIALOGUE:'1',LI_CAMPAIGN:'paired',LI_FRAME_REVIEW:'0'});
  const lexicon=await openExternalLexicon({legacy:null});
  const linter=scopedProvider('Harper',await openHarper(process.env.LI_HARPER??relative('../../rever-full-prototype/.runs/runtime')));
  const python=process.env.LI_PARSER??relative('../../rever-manual-agreement/.runs/parser/bin/python');
  const ownPython=relative('../.runs/mlx/bin/python');
  const raw={id,rev,profile,weights:defaultWeights,python:process.env.LI_PYTHON??(existsSync(ownPython)?ownPython:relative('../../rever-best-local-lab/.venv/bin/python'))};
  let manifest={};
  try{manifest=JSON.parse(readFileSync(defaultWeights+'/verified.json','utf8'))}catch{}
  if(profile==='compact'&&defaultWeights===labWeights){
    try{const m=JSON.parse(readFileSync(relative('../../rever-best-local-lab/model-info.json')));manifest={id:m.id,revision:m.sha}}catch{}
  }
  const legacy={...raw,runtime:'mlx',disabled:process.env.LI_DISABLE_MODEL==='1'||manifest.id!==id||manifest.revision!==rev||!existsSync(defaultWeights+'/model.safetensors')||!existsSync(raw.python)};
  const runtime=process.env.LI_RUNTIME??'mlx';
  if(!['mlx','llama.cpp'].includes(runtime))throw Error('unknown model runtime');
  const quant=process.env.LI_GGUF_QUANT??'q8';
  if(!['q8','q5km'].includes(quant))throw Error('unknown GGUF quantization');
  const gguf=JSON.parse(readFileSync(new URL(quant==='q8'?'./gguf-lock.json':'./gguf-q5-lock.json',import.meta.url)));
  if(runtime==='llama.cpp'&&profile!=='standard')throw Error('GGUF is pinned to standard');
  const bridge=process.env.LI_LLAMA_BRIDGE;
  const config=runtime==='mlx'?legacy:{...raw,id:gguf.id,rev:gguf.revision,runtime,sha256:gguf.sha256,
    engineVersion:gguf.llamaVersion,memoryMetric:'process peak RSS',disabled:process.env.LI_DISABLE_MODEL==='1'||
      !bridge||!existsSync(bridge)||!existsSync(defaultWeights+'/'+gguf.file)||!existsSync(defaultWeights+'/tokenizer.json')||!existsSync(raw.python)};
  const model=modelWorker(config);
  const maskRevision='bb432e3f5502192ed482fae6a2bb0124ef61c51d';
  const maskDir=process.env.LI_MASK_DIR??relative('../.runs/models/'+maskRevision);
  const maskPython=process.env.LI_ORT_PYTHON??relative('../.runs/noon-ort/bin/python');
  const masked=modelWorker({id:'Xenova/roberta-base',rev:maskRevision,profile:'cpu-int8',script:'./masked.py',weights:maskDir,python:maskPython,
    disabled:process.env.LI_DISABLE_MODEL==='1'||!existsSync(maskDir+'/model_quantized.onnx')||!existsSync(maskPython)});
  const relationManifest=JSON.parse(readFileSync(new URL('./relation-assets.json',import.meta.url)));
  const relationRoot=process.env.LI_RELATION_DIR??relative('../.runs/models/'+relationManifest.revision);
  const relation=modelWorker({id:'Xenova/nli-deberta-v3-small',rev:relationManifest.revision,profile:'cpu-int8',
    script:'./relation-worker.py',weights:relationRoot,python:maskPython,memoryMetric:'process peak RSS',
    disabled:process.env.LI_DISABLE_MODEL==='1'||!existsSync(relationRoot+'/model_quantized.onnx')||!existsSync(maskPython)});
  const spanRevision='4e0d91096b13cb313b43a14f35fdbb311a6d9728';
  const spanRoot=process.env.LI_SPAN_DIR??relative('../.runs/models/'+spanRevision);
  const span=modelWorker({id:'Xenova/t5-small',rev:spanRevision,profile:'cpu-int8',script:'./span-worker.py',weights:spanRoot,python:maskPython,
    disabled:process.env.LI_DISABLE_MODEL==='1'||!existsSync(spanRoot+'/decoder_model_quantized.onnx')||!existsSync(maskPython),memoryMetric:'process peak RSS'});
  const forms=process.env.LI_LT_PORT===undefined?createFormWorker():null;
  const subjectParser=existsSync(python)?openSubjectParser(python,true):null;
  if(process.env.LI_PARSER_PREWARM!=='0')subjectParser?.prime();
  const studio=await createStudio({lexicon,linter,subjectParser:scopedProvider('spaCy',subjectParser),
    formChecker:scopedProvider('LanguageTool',openFormChecker(process.env.LI_LT_PORT,forms?.request,process.env.LI_NOUN_RULES!=='0'?nounAgreementRules:undefined)),arm:'A',bestArm:'B',indexedPrefix:true,preserveDraft:true,sourceBoundWordChecks:true,scopedGrammar:true,guardedRelative:true,
    onTrace:t=>collector.getStore()?.push(mapTrace(t))});
  const solveMirror=mirrorGap(lexicon);
  let frames,outerIndex;
  let clauseIndex;
  const composeMirror=mirrorComposer(lexicon);
  const soundsFor=soundSearch(lexicon);
  const meaning=openMeaning();
  const documentProof=(text,c)=>verify(text,c,w=>lexicon.pronunciationPhones(w)??[]);
  const prepareProof=c=>c.syllablesPerLine||c.rhymeScheme?lexicon.load('cmudict'):Promise.resolve();
  async function checkWord(value,wf,sounds,strict=false){
    const rules=wordConstraints(wf);
    if(!rules.length&&!hasSound(wf))return {state:'pass',checks:[]};
    if(typeof value!=='string'||value.length>8000)err('word');
    if(!value.trim()||value.includes('◇'))return {state:'pending',checks:[]};
    if(!/^\p{L}+(?:['’\-]\p{L}+)*$/u.test(value))err('word filters require a single word');
    await lexicon.prepare(['core',...(wf.pos?['esdb','specialist']:[])]);
    let sound;
    if(hasSound(wf)){
      await lexicon.load('cmudict');
      sound=sounds.inspect(value,wf);
      if(!rules.length)return {state:sound.state,sound};
    }
    let plan;
    try{plan=createConstraintPlan({id:'li-word',targets:[{id:'slot',constraints:rules}]})}catch{err('invalid word filter')}
    const candidate=createSearchCandidate({id:stableId(value),surface:value,provenance:{source:'input',reference:'candidate'},
      record:wf.pos?(strict?wordRecord(lexicon,value):lexicon.wordConstraintRecord(value)):null});
    const check=plan.inspectCandidate({targetId:'slot',candidate});
    const word=check.disposition==='retain-verified'?'pass':check.disposition==='reject'?'fail':'unverified';
    return {state:word==='fail'||sound?.state==='fail'?'fail':word==='unverified'||sound?.state==='unverified'?'unverified':'pass',detail:check,...(sound?{sound}:{})};
  }
  function configFor(q){
    const studio=q.studio??'best',c={...constraints(q.constraints)},wf=filters(q.filters);
    if(!studios.includes(studio))err('studio');
    if(studio==='palindrome'){if(c.palindrome===false)err('palindrome studio requires mirror');c.palindrome=true}
    if(studio==='acrostic'&&!c.acrostic)err('provide acrostic initials');
    return {studio,c,wf};
  }
  async function recommend(q,onPreview){
    fields(q,['studio','text','selection','filters','constraints','mode','limit','trace','preference','meaning','brief','preferredWords','mirrorMode','browse','explore','creativePolicy','placement']);
    const {studio:kind,c,wf}=configFor(q);
    if(q.browse!==undefined&&(kind!=='words'||q.meaning!==undefined))err('browse applies to Word Finder filters only');
    const browsing=q.browse===undefined?null:browseSettings(q.browse);
    let page;
    const originalSelection=q.selection;
    if(originalSelection)q={...q,selection:narrowSelection(q.text,originalSelection)};
    const publicRows=originalSelection===q.selection?items=>items:items=>items.map(row=>row.edit?
      {...row,edit:selectedEdit(q.text,originalSelection,q.selection,row.edit.insertText)}:row);
    if(originalSelection!==q.selection&&onPreview){
      const emit=onPreview;onPreview=items=>emit(publicRows(items));
    }
    const inferredDescription=kind==='phrase'&&typeof q.text==='string'&&!q.selection&&!q.text.includes('◇')&&
      !q.meaning&&(!q.mode||q.mode==='hybrid')&&(q.text.length>80||wordsOf(q.text).length>=5);
    if(inferredDescription)q={...q,meaning:q.text.trim()};
    const multi=kind==='palindrome'&&typeof q.text==='string'&&(q.text.match(/◇/gu)?.length??0)>1;
    if(multi&&(q.selection||q.text.split('◇').length>7||/[\p{L}\p{M}\p{N}’'-]◇|◇[\p{L}\p{M}\p{N}’'-]|◇◇/u.test(q.text)))err('Use two to six separate ◇ markers at word boundaries.');
    if(q.preferredWords!==undefined&&(kind!=='palindrome'||!Array.isArray(q.preferredWords)||q.preferredWords.length>16||
      q.preferredWords.some(w=>typeof w!=='string'||!/^[a-z]{1,48}$/i.test(w))))err('preferredWords');
    if(q.mirrorMode!==undefined&&(kind!=='palindrome'||!['form','sentence','poetry'].includes(q.mirrorMode)))err('mirrorMode');
    const sounds=soundsFor(c.pronunciations);
    const wordCheck=(value,rules)=>checkWord(value,rules,sounds,kind==='words'&&Boolean(q.meaning));
    if(q.text!==undefined&&typeof q.text!=='string')err('text');
    const filling=q.selection||q.text?.includes('◇');
    if(q.placement!==undefined&&(kind!=='slogan'||filling||!['standalone','onsite','brand'].includes(q.placement)))err('placement needs a whole slogan brief and standalone, onsite or brand');
    const cue=kind==='phrase'&&filling?q.meaning:undefined;
    const slotMeaning=kind==='phrase'&&filling&&q.meaning!==undefined;
    if(slotMeaning){
      if(!isText(q.meaning,480))err('Describe the missing expression in 1 to 480 characters.');
      if(q.brief!==undefined&&!isText(q.brief,640))err('brief');
      if(q.mode&&!['hybrid','context'].includes(q.mode)||process.env.LI_EXPRESSION==='legacy')
        err('Use automatic, context or hybrid mode to fit a meaning into the draft.');
      q={...q,meaning:undefined,brief:['Intended meaning: '+q.meaning.trim(),q.brief&&'Writing style: '+q.brief.trim()].filter(Boolean).join('\n')};
    }
    const defaultMode=kind==='palindrome'&&filling?'baseline':
      ['creative','phrase'].includes(kind)&&filling&&!q.meaning?'context':'hybrid';
    const limit=q.limit??5,mode=q.mode??defaultMode;
    if(!Number.isInteger(limit)||limit<1||limit>20||!['baseline','hybrid','rerank','contrast','focused','infill','masked','span','span-rerank','context','guided'].includes(mode))err('mode or limit');
    if((mode.startsWith('span')||mode==='context')&&!['creative','phrase'].includes(kind))err('span mode requires Creative or Phrase');
    if(kind!=='best'&&['focused','infill','masked','guided'].includes(mode))err('this proposal mode only applies to Best');
    if(!['best','creative','phrase'].includes(kind)&&!['hybrid','baseline'].includes(mode))err('unsupported mode for this studio');
    if(q.creativePolicy!==undefined&&(kind!=='creative'||!['sentence','original'].includes(q.creativePolicy)||mode!=='context'))err('Creative policy requires Creative and context mode');
    if(q.trace!==undefined&&typeof q.trace!=='boolean')err('trace');
    if(q.preference!==undefined&&!['familiar','neutral','uncommon'].includes(q.preference))err('preference');
    if(q.preference!==undefined&&kind!=='best')err('preference only on best');
    if(q.selection!==undefined&&!['best','creative','phrase','slogan','poetry','acrostic','palindrome'].includes(kind))err('selection unsupported');
    if(Object.keys(wf).length&&!['best','words'].includes(kind))err('word filters require Best or Words');
    if(['dictionary','writing'].includes(kind))err('use dictionary or evaluate route');
    if(q.brief!==undefined){
      const directed=['slogan','poetry','acrostic','palindrome'].includes(kind)||
        (filling&&(mode==='guided'||mode==='context'||(kind==='phrase'&&mode==='hybrid')));
      if(!directed||!isText(q.brief,slotMeaning?1160:640))err('brief');
    }
    if(q.meaning!==undefined&&(!['words','phrase'].includes(kind)||!isText(q.meaning,480)||q.selection||q.text?.includes('◇')||!['baseline','hybrid'].includes(mode)))err('meaning');
    if(kind!=='words'&&!q.meaning&&!isText(q.text,1600))err('text');
    const author=q.brief;
    const explore=exploration(q,kind,mode,filling);
    if(explore&&kind!=='palindrome'&&filling)q={...q,brief:[author,explore.instruction].filter(Boolean).join('\n')};
    await prepareProof(c);
    const intended=Boolean(q.brief)&&(process.env.LI_DIRECTION==='intent'||(kind==='best'&&process.env.LI_DIRECTION!=='legacy'));
    const traces=[],stages={modelOffered:[],modelAdmitted:[],modelShortlist:[],textRejected:[]};
    const warnings=[];
    if(explore)stages.explore={batch:explore.batch,lens:explore.lens,excluded:explore.omit.size,avoided:[]};
    const keepUnseen=row=>{
      if(!explore?.seen(row))return true;
      stages.explore.avoided.push(row.id);return false;
    };
    let phoneticState=null;
    let runtimeModel=q.meaning?meaning:mode.startsWith('span')?span:mode==='masked'?masked:model;
    let rows=[],poolScope,baselineHead=[],reranked=false,modelUsed=false;
    async function ask(op,payload){
      try{const data=await model.ask(op,payload);modelUsed=true;return data}
      catch(e){warnings.push({stage:op,message:e.message});return null}
    }
    const editable=['best','creative','phrase','slogan','poetry','acrostic','palindrome'].includes(kind)&&(q.selection||q.text?.includes('◇'));
    const exactSlot=editable&&!multi?editingSlot(q):null;
    const feasible=feasibility(c,exactSlot);
    if(multi)amendFeasibility(feasible,q.text,c);
    // A required word already in fixed text must not force a second copy.
    const missing=[];
    if(exactSlot&&c.requiredWords?.length){
      const present=new Set(wordsOf(exactSlot.left+' '+exactSlot.right).map(w=>w.toLowerCase()));
      for(const word of c.requiredWords){
        const key=word.normalize('NFC').toLowerCase();
        if(!present.has(key))missing.push(word);
        present.add(key);
      }
    }
    // The shared Studio calls label every supplied pool 'model'. Attribute
    // these separately so a manual requirement is never counted as inference.
    async function fromRequirement(run){
      const before=traces.length;
      const result=await run();
      for(const item of traces.slice(before)){
        if(item.sources.model){
          item.sources.required=item.sources.model;
          delete item.sources.model;
        }
      }
      return result;
    }
    const validRow=(key,completed,source,retainRejection=true)=>{
      let edit;
      if(exactSlot){
        const {left,right}=exactSlot;
        if(!completed.startsWith(left)||!completed.endsWith(right)||completed.length<=left.length+right.length){
          (stages.anchorRejected??=[]).push(stableId(key));return null;
        }
        const inserted=completed.slice(left.length,completed.length-right.length);
        if(exactSlot.previous&&inserted.toLowerCase()===exactSlot.previous.toLowerCase()){
          (stages.sameSelection??=[]).push(stableId(key));
          return null;
        }
        edit={span:q.selection?[q.selection.start,q.selection.end]:[left.length,left.length+1],
          insertText:inserted,spanUnit:'UTF-16 [start,end)'};
      }
      const proof=documentProof(completed,c);
      if(proof.state!=='pass'){if(retainRejection)stages.textRejected.push({id:stableId(key),proof});return null}
      const sound=hasSound(wf)?sounds.inspect(key,wf):null;
      if(sound&&sound.state!=='pass')return null;
      return {id:stableId(key),...(edit?{edit}:{}),...(sound?{sound}:{}),value:key,completed,source,proof,wordFilters:Object.keys(wf).length?{state:'pass',applied:wf}:null};
    };
    await collector.run(traces,async()=>{
      if(feasible.state==='conflict'){poolScope='fixed constraints conflict before generation';return}
      if(q.meaning){
        const docAllowed=kind==='words'&&Object.keys(c).length?word=>documentProof(word,c).state==='pass':null;
        const found=await meaningCandidates({q,wf,worker:meaning,lexicon,sounds,docAllowed,wordCheck,validRow,stages,warnings});
        rows=found.rows;phoneticState=found.state;modelUsed=Boolean(found.used);
        poolScope='WordNet gloss retrieval, up to 1500 senses per channel and 500 matching-form senses before final word checks';
        stages.task={kind:'meaning',input:inferredDescription?'inferred description':'meaning'};
        if(mode==='hybrid'&&process.env.LI_EXPRESSION!=='legacy'){
          baselineHead=rows.slice(0,24).map(row=>row.id);
          stages.retrieval={...meaning.state(),used:Boolean(found.used),ranking:rows.map(row=>row.id)};
          runtimeModel=model;
          modelUsed=false;
          rows=await findExpression({q,wf,c,rows,ask,lexicon,wordCheck,validRow,stages,explore,meaning});
          reranked=Boolean(stages.expressionReview);
          if(rows.length&&phoneticState==='unverified')phoneticState=null;
          poolScope+=' plus independently verified reverse lookup proposals and descriptions compared in context';
        }
        return;
      }
      if(kind==='best'){
        const slot=writingSlot(q),text=slot.left+'◇'+slot.right;
        const input={text:q.text,selection:q.selection,preference:q.preference,filters:wf};
        if(missing.length===1&&/^[a-z]+(?:['’-][a-z]+)*$/i.test(missing[0])){
          const key=missing[0].toLowerCase();
          if(hasSound(wf)){
            await lexicon.load('cmudict');
            const proof=sounds.inspect(key,wf);
            stages.requiredSound=proof;
            if(proof.state==='unverified')phoneticState='unverified';
          }
          const offered=wf.rhymeWith?.toLowerCase()===key?[]:[key];
          const checked=await fromRequirement(()=>studio.best(input,[],offered,Infinity));
          rows=checked.candidates.map(r=>validRow(r.word,r.text,'required-word')).filter(Boolean);
          stages.requiredFromGap=[key];
          poolScope='Single mandatory word checked against core, word filters, grammar and completed draft';
          return;
        }
        const payload={draft:text,wordFilters:wf,documentConstraints:c};
        // These two sources are independent until both pools enter the same validator.
        const direct=mode==='guided'?ask(intended?'intentional':'guided_words',{...payload,brief:q.brief,minimum:1,maximum:1}):
          ['hybrid','contrast','focused'].includes(mode)
          ?ask(mode==='focused'?'focused':'propose',payload):null;
        const maskTask=['masked','guided'].includes(mode)?masked.ask('propose',payload).then(result=>({result}),e=>({error:e.message})):null;
        let base;
        try{
          let offered=null;
          if(hasSound(wf)){
            const pool=await sounds.candidates(wf);
            phoneticState=pool.state;
            offered=pool.keys;
            stages.soundPool=ids(offered);
          }
          base=await studio.best(input,[],offered,Infinity)
        }
        catch(error){await direct;throw error}
        rows=base.candidates.map(r=>validRow(r.word,r.text,'best-B')).filter(Boolean);
        baselineHead=rows.slice(0,16).map(r=>r.id);
        const shortlist=rows.slice(0,16),tail=rows.slice(16);
        poolScope='Best B full ranking; model scores first 16 plus up to 8 admitted proposals';
        if(mode==='baseline')return;
        if(rows.length&&mode!=='guided')onPreview?.(rows.slice(0,limit));
        if(mode==='guided'){
          const result=await guidedWord({input,draft:text,brief:q.brief,base:rows,masked:maskTask,direct,studio,lexicon,stages,validRow,warnings,
            preview:onPreview?items=>{if(items.length)onPreview(items.slice(0,limit))}:null});
          stages.maskedModel={...masked.state(),used:result.maskedUsed};
          rows=q.brief?result.rows:await reviewInsertions(result.rows,text,ask,stages,lexicon);
          reranked=Boolean(stages.readingReview);
          poolScope='Verified full-context and single-token proposals interleaved, then retained Best B';
          return;
        }
        if(mode==='masked'){
          const {result,error}=await maskTask;
          if(error){warnings.push({stage:'masked',message:error});return}
          modelUsed=true;
          const scores=new Map(result);
          const offered=[...scores.keys()];
          stages.modelOffered=ids(offered);
          const accepted=await studio.best(input,[],offered,Infinity);
          const ranked=accepted.candidates.map(r=>validRow(r.word,r.text,'masked-lm')).filter(Boolean)
            .map(r=>({...r,maskLogit:scores.get(r.value.toLowerCase())})).sort((a,b)=>b.maskLogit-a.maskLogit);
          stages.modelAdmitted=ranked.map(r=>r.id);
          stages.modelShortlist=stages.modelAdmitted;
          const seen=new Set(stages.modelAdmitted);
          rows=[...ranked,...rows.filter(r=>!seen.has(r.id))];reranked=!!ranked.length;
          poolScope='64 single-token masked proposals checked in Best plus retained Best B tail';return;
        }
        if(mode!=='rerank'){
          let offered;
          if(mode==='infill'){
            const written=await ask('sentences',payload);
            stages.completedProposals=written??[];
            const inserts=(written??[]).map(line=>extractInsertion(line,text)).filter(w=>w&&/^[a-z]+(?:[-'][a-z]+)*$/i.test(w)).map(w=>w.toLowerCase());
            const direct=await ask('propose',payload);
            offered=[...new Set([...inserts,...(direct??[])])].slice(0,8);
          }else offered=await direct;
          if(offered){
            stages.modelOffered=ids(offered);
            if(offered.length){
              const checked=await studio.best(input,[],offered,Infinity);
              for(const r of checked.candidates){
                const rr=validRow(r.word,r.text,'local-model');
                if(!rr)continue;
                stages.modelAdmitted.push(rr.id);
                const exists=shortlist.find(a=>a.id===rr.id);
                if(exists)exists.source='best-B+local-model';
                else{if(tail.some(t=>t.id===rr.id))rr.source='best-B+local-model';shortlist.push(rr)}
              }
            }
          }
        }
        stages.modelShortlist=shortlist.map(r=>r.id);
        if(!shortlist.length)return;
        const values=await ask('rank',{text,options:shortlist.map(w=>w.value),contrast:mode==='contrast'});
        if(!values||values.length!==shortlist.length||!values.every(Number.isFinite)){
          if(values)warnings.push({stage:'rank',message:'invalid scores'});
          return;
        }
        const seen=new Set(stages.modelShortlist);
        rows=[...shortlist.map((r,i)=>({...r,modelLogScore:values[i]})).sort((a,b)=>b.modelLogScore-a.modelLogScore),...tail.filter(r=>!seen.has(r.id))];
        reranked=true;
      }else if(kind==='words'){
        if(browsing){
          const result=await browseWords({lexicon,sounds,wf,c,validRow,settings:browsing,trace:q.trace});
          rows=result.rows;page=result.page;stages.inventory=result.stats;
          phoneticState=result.state;poolScope='page of matching surface spellings under core keys; exact-case evidence from ESDB and SPECIALIST';
          return;
        }
        const result=await findEligibleWords({lexicon,sounds,wf,c,validRow,trace:q.trace});
        rows=result.rows;
        stages.inventory=result.stats;
        phoneticState=result.state;
        poolScope=result.stats.overflow?'first 150 verified words after all constraints':
          'all verified matches in '+result.stats.order+' order';
      }else if(kind==='creative'||kind==='phrase'){
        const hasSlot=Boolean(q.selection)||q.text.includes('◇')||kind==='creative';
        const slot=hasSlot?(exactSlot??writingSlot(q)):null;
        const draft=slot?slot.left+'◇'+slot.right:q.text;
        const input={text:draft};
        const creative=kind==='creative';
        const result=await studio.phraseFinder(input,creative,Infinity);
        poolScope=slot?'full retained WordNet A pool':'full WordNet phrase substring matches';
        rows=result.candidates.map(r=>validRow(r.word,r.text??r.word,'wordnet-A')).filter(Boolean);
        baselineHead=rows.slice(0,16).map(r=>r.id);
        if(slot&&missing.length>=(creative?1:2)&&missing.length<=5){
          await lexicon.load('core');
          if(missing.every(word=>lexicon.searchRecord(word.toLowerCase()))){
            const proposed=missing.join(' ');
            const checked=await fromRequirement(()=>studio.phraseFinder(input,creative,Infinity,[proposed]));
            const extra=checked.candidates.map(r=>validRow(r.word,r.text,'required-sequence')).filter(Boolean);
            stages.requiredFromGap=missing;
            rows.push(...extra);
            poolScope+=' plus required words in supplied order';
          }
        }
        if((mode.startsWith('span')||mode==='context')&&!slot)err('insertion mode requires a gap or selected word');
        if(!slot||mode==='baseline')return;
        if(mode.startsWith('span')){
          let proposals;
          try{proposals=await span.ask('propose',{draft,phrase:!creative});modelUsed=true}
          catch(error){warnings.push({stage:'span',message:error.message});return}
          const weights=new Map(proposals.map(([w,s])=>[w.toLowerCase(),s]));
          stages.modelOffered=ids(proposals.map(p=>p[0]));
          const result=await studio.phraseFinder(input,creative,Infinity,proposals.map(p=>p[0]));
          const checked=result.candidates.map(r=>validRow(r.word,r.text,'span-lm')).filter(Boolean)
            .map(r=>({...r,spanScore:weights.get(r.value.toLowerCase())})).sort((a,b)=>b.spanScore-a.spanScore);
          if(mode==='span-rerank'&&checked.length>1){
            const head=checked.slice(0,16);
            try{
              const scores=await masked.ask('span-scores',{draft,options:head.map(r=>r.value)});
              if(scores.length!==head.length)throw Error('span score alignment');
              for(let i=0;i<head.length;i++){
                const [word,fit,boundary]=scores[i];
                if(word!==head[i].value||!Number.isFinite(fit))throw Error('span score alignment');
                head[i].maskedFit=fit;head[i].rightBoundaryFit=boundary;
                head[i].contextRankScore=fit+.25*(boundary??0)+.2*head[i].spanScore;
              }
              head.sort((a,b)=>b.contextRankScore-a.contextRankScore);
              checked.splice(0,head.length,...head);
              stages.contextScorer=masked.state();
            }catch(error){warnings.push({stage:'span-scores',message:error.message})}
          }
          stages.modelAdmitted=checked.map(r=>r.id);
          stages.modelShortlist=stages.modelAdmitted;
          const seen=new Set(stages.modelAdmitted);
          rows=[...checked,...rows.filter(r=>!seen.has(r.id))];reranked=!!checked.length;
          poolScope+=' plus up to 32 constrained decoder completions';return;
        }
        const revisedPhrase=!creative&&['context','hybrid'].includes(mode)&&process.env.LI_EXPRESSION!=='legacy';
        if(mode==='context'||revisedPhrase){
          const rewrite=revisedPhrase&&(slot.previous||q.brief);
          const prose=creative&&q.creativePolicy==='sentence'&&!q.brief;
          const fastCue=cue&&!slot.previous&&process.env.LI_CUE!=='wide';
          let proposals=fastCue?[]:prose?await ask('studio/prose',{sentence:draft.replace('◇','[BLANK]'),original:slot.previous,constraints:c}):rewrite?await ask('studio/replacements',{passage:draft,original:slot.previous,direction:q.brief,constraints:c}):await ask(intended?'intentional':'context_fills',{draft,phrase:!creative,constraints:c,brief:q.brief,minimum:creative?1:2,maximum:5});
          if(!proposals){
            if(revisedPhrase||prose){
              stages.unreviewedCount=rows.length;
              rows=rows.filter(r=>r.source==='required-sequence');
              poolScope+='; contextual ranking unavailable, unreviewed index fragments withheld';
            }
            return;
          }
          if(rewrite&&!fastCue&&process.env.LI_REWRITE!=='legacy'){
            const expanded=await ask('studio/rewrite_passage',{passage:draft,original:slot.previous,direction:q.brief,constraints:c});
            stages.alternatives=expanded;
            if(expanded)proposals=[...new Set([...expanded,...proposals])];
            if(process.env.LI_REWRITE!=='short'&&draft.length<=190&&
               (!slot.previous||proposals.filter(x=>x.trim().split(/\s+/).length>1).length<3)){
              const lines=await ask('studio/rewrite_lines',{sentence:draft,original:slot.previous,direction:q.brief,constraints:c});
              stages.completePassages=lines;
              const exact=(lines??[]).map(line=>extractInsertion(line,draft)).filter(Boolean);
              stages.extracted=exact;
              proposals=[...new Set([...exact,...proposals])];
            }
          }
          if(revisedPhrase&&!rewrite&&process.env.LI_CONNECTIONS!=='0'){
            const discourse=await ask('studio/connections',{draft});
            stages.connectionProposals=discourse;
            if(discourse)proposals=[...new Set([...proposals,...discourse])];
          }
          if(cue){
            const alternatives=await ask('studio/cue_fill',{meaning:cue,sentence:draft,original:slot.previous,direction:q.brief,constraints:c});
            stages.cueProposals=alternatives;
            if(alternatives)proposals=[...new Set([...alternatives,...proposals])];
          }
          stages.rawProposals=proposals;
          const clean=proposals.map(w=>extractInsertion(w,draft)??w.replace(/[.,!?:;]+$/u,'')).filter(value=>
            ((rewrite&&stages.extracted?.includes(value))||cue&&stages.cueProposals?.includes(value)?/^[a-z]+(?:['’-][a-z]+)*(?: [a-z]+(?:['’-][a-z]+)*){1,11}$/i:
              rewrite?/^[a-z]+(?:['’-][a-z]+)*(?: [a-z]+(?:['’-][a-z]+)*){1,5}$/i:
              /^[a-z]+(?:['’-][a-z]+)*(?: [a-z]+(?:['’-][a-z]+)*){0,4}$/i).test(value)&&
            (creative||value.includes(' '))&&value.toLowerCase()!==slot.previous?.toLowerCase());
          stages.modelOffered=ids(proposals);
          const checked=await studio.phraseFinder(input,creative,Infinity,clean);
          const positions=new Map(clean.map((w,i)=>[w,i]).reverse());
          const priority=checked.candidates.map(r=>validRow(r.word,r.text,'local-model:insertion')).filter(Boolean)
            .sort((a,b)=>positions.get(a.value)-positions.get(b.value));
          stages.modelAdmitted=priority.map(r=>r.id);
          rows=[...priority,...rows];poolScope+=' with directly verified contextual insertions';
          if(prose){
            const head=priority.slice(0,10);
            let fit=head.length?await ask('editorial',{task:'insertion',options:head.map(r=>slot.left.slice(-320)+'[['+r.edit.insertText+']]'+slot.right.slice(0,320))}):[];
            if(slot.previous&&fit&&!fit.some(n=>n>=0)){
              const alternate=await ask('studio/prose',{sentence:draft.replace('◇','[BLANK]'),constraints:c});
              stages.repairProposals=alternate;
              const options=(alternate??[]).filter(v=>/^[a-z]+(?:['’-][a-z]+)*(?: [a-z]+(?:['’-][a-z]+)*){0,4}$/i.test(v));
              const retry=await studio.phraseFinder(input,true,Infinity,options);
              const items=retry.candidates.map(r=>validRow(r.word,r.text,'local-model:repair')).filter(Boolean)
                .sort((a,b)=>options.indexOf(a.value)-options.indexOf(b.value));
              if(items.length){
                head.splice(0,head.length,...items);
                stages.modelOffered.push(...ids(alternate));
                stages.modelAdmitted.push(...items.map(r=>r.id));
                fit=await ask('editorial',{task:'insertion',options:items.map(r=>slot.left.slice(-320)+'[['+r.edit.insertText+']]'+slot.right.slice(0,320))});
              }
            }
            const similarity=head.length&&slot.previous?await ask('editorial',{task:'paraphrase',options:head.map(r=>
              JSON.stringify({original:slot.left.slice(-280)+slot.previous+slot.right.slice(0,280),revised:slot.left.slice(-280)+r.edit.insertText+slot.right.slice(0,280)}))}):null;
            stages.creativeSentence={source:slot.previous?'selection':'gap',generated:proposals.length,verified:head.length,reviewed:fit?.length??0};
            rows=head.map((r,i)=>({...r,fitEvidence:{grammarMargin:fit?.[i]??null,meaningMargin:similarity?.[i]??null,originalRank:i+1}}))
             .filter(r=>r.fitEvidence.grammarMargin!==null&&r.fitEvidence.grammarMargin>=0)
             .sort((a,b)=>Number(b.fitEvidence.meaningMargin>0)-Number(a.fitEvidence.meaningMargin>0));
            if(rows.some(r=>r.fitEvidence.meaningMargin>0))rows=rows.filter(r=>r.fitEvidence.meaningMargin>0);
            poolScope='sentence alternatives with local contextual review';
          }
          if(revisedPhrase){
            stages.task={kind:slot.previous?'replacement':'gap',direction:Boolean(q.brief),slotMeaning:Boolean(slotMeaning),requested:mode};
            rows=await fitPhrases({q,rows,slot,ask,stages,cue});
            reranked=Boolean(stages.phraseReview);
          }
          return;
        }
        const head=rows.slice(0,16);
        if(mode!=='rerank'){
          const proposals=await ask('phrases',{draft,constraints:c});
          if(proposals){
            const inserts=proposals.map(p=>extractInsertion(p,draft)??p);
            stages.rawProposals=proposals;
            const acceptable=inserts.filter(w=>typeof w==='string'&&w.length<=120&&/^[a-z]+(?:['’-][a-z]+)*(?: [a-z]+(?:['’-][a-z]+)*){0,5}$/i.test(w)&&(creative||w.includes(' '))&&w.toLowerCase()!==slot.previous?.toLowerCase());
            stages.modelOffered=ids(inserts.filter(w=>typeof w==='string'));
            const checked=await studio.phraseFinder(input,creative,Infinity,acceptable);
            for(const r of checked.candidates){
              const row=validRow(r.word,r.text,'local-model:phrase');
              if(row){stages.modelAdmitted.push(row.id);if(!head.some(h=>h.id===row.id))head.push(row)}
            }
          }
        }
        stages.modelShortlist=head.map(r=>r.id);
        if(head.length){
          const scores=await ask('rank',{text:draft,options:head.map(h=>h.value),phrase:true,contrast:mode==='contrast'});
          if(scores?.length===head.length&&scores.every(Number.isFinite)){
            const seen=new Set(stages.modelShortlist);
            rows=[...head.map((r,i)=>({...r,modelLogScore:scores[i]})).sort((a,b)=>b.modelLogScore-a.modelLogScore),...rows.filter(r=>!seen.has(r.id))];
            poolScope+=' plus screened local phrase shortlist';reranked=true;
          }
        }
      }else{
        poolScope='bounded creative proposals verified against document constraints';
        if(kind!=='palindrome'&&(q.selection||q.text.includes('◇'))){
          const result=await editForm({q,c,mode,studio,lexicon,sounds,masked,meaning,ask,validRow,stages,warnings});
          if(result.used&&!modelUsed)runtimeModel=masked;
          rows=result.rows;modelUsed||=Boolean(result.used);phoneticState=result.state;
          poolScope='fixed draft anchors, inferred form constraints, checked lexical and local model insertions';return;
        }
        const verse=kind==='poetry'||kind==='acrostic';
        const composeBrief=kind==='palindrome'?q.brief??q.text:
          [q.text,author&&'Creative direction — '+author,explore?.instruction].filter(Boolean).join('\n');
        const payload={form:kind,brief:composeBrief,constraints:c};
        if(kind==='slogan'&&process.env.LI_PLACEMENT!=='0'&&(q.placement||(!(c.maxWords<=6)&&!c.excludeLetters&&!c.maxChars&&!c.positions?.length))){
          const placement=q.placement??'standalone';
          const scene={standalone:'Standalone poster without images. Make subject, action and relevant destination clear.',onsite:'On-site sign next to the visible object. Prioritize a specific immediate action.',brand:'Brand line with a logo. Connect the product to a distinctive idea or benefit.'}[placement];
          payload.placement=placement;
          payload.setting=scene;
          stages.placement={placement,scene};
        }
        if(author&&kind!=='palindrome')stages.directionInput={applied:true,scope:'whole draft'};
        let originalVerse;
        const sloganSeeds=new Set();
        async function compose(op){
          const proposals=await ask(op,payload.setting?{...payload,brief:payload.brief+'\nPlacement — '+payload.setting}:payload);
          for(const candidate of proposals??[]){
            if(op==='studio/concept_copy'||op==='studio/source_copy')stages.campaignConcept=candidate.concept;
            const p=op==='lexical_copy'||op==='studio/concept_copy'||op==='studio/source_copy'?candidate.text:candidate;
            if(!isText(p,8000))continue;
            if(kind==='slogan')sloganSeeds.add(p);
            if(op==='verse'&&!originalVerse)originalVerse=p;
            stages.modelOffered.push(stableId(p));
            const r=validRow(p,p,'local-model:'+op);
            if(r){
              if(op==='lexical_copy')r.decoding=candidate.decoding;
              rows.push(r);stages.modelAdmitted.push(r.id);
            }
          }
        }
        if(kind==='palindrome'){
          await lexicon.prepare(['core','wordfreq']);
          const preferences=mirrorPreferences(q,c);
          function expandCentre(left='',right=''){
            if(!q.mirrorMode&&!explore)return;
            const anchors=c.requiredWords?.length?c.requiredWords:
              [...preferences.explicit,...preferences.inferred].slice(0,1);
            if(!anchors.length)return;
            const extra=centreBranches(anchors,solveMirror.index());
            const existing=new Set(rows.map(r=>r.value.toLowerCase()));
            const additions=[];
            for(const {value,score} of extra.rows){
              if(existing.has(value.toLowerCase()))continue;
              const r=validRow(value,left+value+right,'centre-mirror',false);
              if(!r)continue;
              existing.add(value.toLowerCase());
              additions.push({...r,mirrorEvidence:{score,reading:'form only',axis:'inside anchor or at boundary'}});
            }
            stages.centreMirror={...extra.stats,admitted:additions.length};
            rows.splice(3,0,...additions.slice(0,16));
            rows.push(...additions.slice(16));
          }
          const order=async(review)=>{
            if(process.env.LI_DIALOGUE==='1'&&review&&q.mirrorMode==='sentence'&&(exactSlot||multi)){
              const text=exactSlot?exactSlot.left+'◇'+exactSlot.right:q.text;
              const anchors=[...new Set([...(c.requiredWords??[]),...preferences.explicit,...wordsOf(text)])]
                .map(w=>w.toLowerCase()).filter(w=>/^[a-z]{3,18}$/.test(w)).slice(0,2);
              if(anchors.length&&wordsOf(text).length<7){
                await lexicon.prepare(['esdb','specialist']);
                clauseIndex??=clauseSearch(lexicon);
                const options=anchors.flatMap(w=>clauseIndex(w,{limit:384,offset:explore?.batch??0,required:c.requiredWords}).rows);
                const aligned=projectClauses(text,c,options,validRow);
                const existing=new Set(rows.map(r=>r.completed.toLowerCase()));
                const additions=aligned.filter(r=>!existing.has(r.completed.toLowerCase()));
                rows.splice(4,0,...additions);
                stages.clauseProjection={anchors,considered:options.length,aligned:aligned.length,added:additions.length};
                if(additions.length)poolScope+=' plus grammar aligned to fixed text';
              }
            }
            if(explore)rows=rows.filter(keepUnseen);
            rows=await orderMirrors(rows,{q,c,lexicon,ask,stages,review,validate:validRow});
            reranked=Boolean(stages.mirrorReview.reviewed);
          };
          if(multi){
            const preferred=[...preferences.explicit,...preferences.inferred];
            const {options,stats}=jointMirror(q.text,c,solveMirror.index(),preferred);
            stages.jointMirror=stats;
            poolScope=stats.scope;
            if(stats.outerConflict){
              feasible.state='conflict';
              feasible.conflicts.push({rules:['palindrome'],reason:'fixed outer letters disagree'});
            }
            for(const {completed,edits,score} of options){
              const row=validRow(completed,completed,'joint-mirror',false);
              if(row)rows.push({...row,edits,mirrorEvidence:{score,reading:'form only'}});
            }
            if(process.env.LI_OUTER!=='0'&&(q.mirrorMode||explore)){
              rows=enrichJoint(rows,{q,c,makeIndex:()=>outerIndex??=buildOuterIndex(lexicon),validRow,stats});
              if(stats.outerPairs)poolScope+=' plus outer pairs surrounding a fixed centre';
            }
            await order(mode!=='baseline'||['sentence','poetry'].includes(q.mirrorMode));
            return;
          }
          if(q.selection||q.text.includes('◇')){
            const slot=exactSlot,solution=solveMirror(slot.left+'◇'+slot.right,c);
            stages.mirror={fixed:solution.fixed,allSingleWordsChecked:solution.fixed.state==='compatible',allPairsChecked:solution.completePairs===true,
              multiwordScope:'up to 4096 matching outer words, with 1200 frequent or required anchors on incomplete pair search (residue up to 96 letters); 24 lexical pivots, three segmentations per boundary'};
            poolScope='exact fixed outer letters, exhaustive core single words, bounded lexical bridges';
            rows=solution.proposals.map(w=>validRow(w,slot.left+w+slot.right,'mirror-gap')).filter(Boolean);
            if(solution.fixed.state==='compatible'&&!solution.fixed.left&&!solution.fixed.right)expandCentre(slot.left,slot.right);
            if(q.mirrorMode||q.preferredWords||q.brief||explore){
              await order(['sentence','poetry'].includes(q.mirrorMode)||mode==='hybrid');
            }else if(mode==='hybrid'&&rows.length>1){
              const head=rows.slice(0,24);
              baselineHead=head.map(r=>r.id);
              const scores=await ask('rank',{text:slot.left+'◇'+slot.right,options:head.map(r=>r.value),phrase:true});
              if(scores?.length===head.length&&scores.every(Number.isFinite)){
                rows=[...head.map((r,i)=>({...r,modelLogScore:scores[i]})).sort((a,b)=>b.modelLogScore-a.modelLogScore),...rows.slice(head.length)];
                reranked=true;
              }
            }
            return;
          }
          if(mode!=='baseline'||q.mirrorMode){
            const {options,trace,reversible}=composeMirror(payload.brief,c);
            const already=new Set(options.map(row=>row.value.toLowerCase()));
            const extra=[];
            const soft=[...new Set([...preferences.explicit,...preferences.inferred])].slice(0,3);
            for(const word of soft){
              const anchors=[...new Set([...(c.requiredWords??[]),word])];
              if(anchors.length>6)continue;
              const added=composeMirror(payload.brief,{...c,requiredWords:anchors});
              for(const item of added.options.slice(0,12)){
                if(already.has(item.value.toLowerCase()))continue;
                extra.push(item);
                already.add(item.value.toLowerCase());
              }
            }
            trace.additionalAnchors=soft;
            trace.additionalOptions=extra.length;
            options.push(...extra);
            stages.mirrorComposition=trace;
            rows=options.flatMap(({value,score})=>{
              const row=validRow(value,value,'two-sided-mirror');
              return row?[{...row,mirrorEvidence:{score,reading:'structural draft'}}]:[];
            });
            if(process.env.LI_FRAMES==='1'&&rows.length&&q.mirrorMode!=='form'){
              if(!frames){
                await lexicon.prepare(['esdb','specialist']);
                frames=createFrames(lexicon);
              }
              const produced=frames.expand(options);
              const added=[];
              for(const {value,pattern} of produced){
                if(already.has(value.toLowerCase()))continue;
                const row=validRow(value,value,'mirror-frame',false);
                if(row)added.push({...row,mirrorEvidence:{pattern,reading:'structural draft'}});
              }
              stages.grammaticalFrames={proposed:produced.length,verified:added.map(r=>r.value)};
              rows.splice(5,0,...added);
            }
            if(!rows.length){
              const spellings=mirrorDrafts(c.requiredWords??[],trace.anchors.flat(),key=>{
                const word=lexicon.searchRecord(key);
                return word&&{surface:word.surface,frequency:lexicon.frequency(key)};
              });
              for(const value of spellings){
                const row=validRow(value,value,'segmented-mirror');
                if(row)rows.push({...row,mirrorEvidence:{reading:'structural draft',reason:'segmented spellings'}});
              }
              trace.structuralFallback=rows.length;
            }
            if(process.env.LI_AXIS!=='0'&&!trace.structuralFallback&&q.mirrorMode!=='form'&&mode!=='baseline'){
              await lexicon.prepare(['esdb','specialist']);
              const branches=axisReadings(options,lexicon,reversible);
              const fresh=[];
              for(const {value,pattern} of branches){
                const row=rows.find(r=>r.value.toLowerCase()===value.toLowerCase())??validRow(value,value,'axis-bridge',false);
                if(!row)continue;
                row.mirrorEvidence={...row.mirrorEvidence,pattern};
                if(!rows.includes(row))fresh.push(row);
              }
              const bridges=fresh.filter(r=>r.mirrorEvidence.pattern!=='two imperative clauses');
              const parallel=fresh.filter(r=>!bridges.includes(r));
              const from=12*(explore?.batch??0);
              const window=parallel.slice(from,from+12);
              const early=[...bridges,...window].slice(0,20);
              rows.splice(8,0,...early);
              rows.push(...fresh.filter(r=>!early.includes(r)));
              trace.axis={proposed:branches.length,added:fresh.length,from,prioritized:early.length};
            }
            if(['clause','flow','curate','screen','screen-pick','consensus','grounded','literary','nested','directed','voice','images'].includes(process.env.LI_READING)&&mode!=='baseline'&&(!q.mirrorMode||q.mirrorMode==='sentence')){
              const anchor=trace.anchors[0]?.[0];
              if(anchor&&/^[a-z]{2,20}$/.test(anchor)){
                await lexicon.prepare(['esdb','specialist']);
                clauseIndex??=clauseSearch(lexicon);
                const {rows:proposed,...stats}=clauseIndex(anchor,{offset:explore?.batch??0,required:c.requiredWords});
                const unique=v=>wordsOf(v.toLowerCase()).join(' ');
                const excluded=new Set((q.explore?.exclude??[]).map(unique));
                const fresh=[],seen=new Set();
                const original=new Map(rows.map(row=>[unique(row.value),row]));
                for(const {value,pattern,merit} of proposed){
                  const k=unique(value);
                  if(excluded.has(k)||seen.has(k))continue;
                  // Prefer an existing declaration to the same words turned into a question.
                  const existing=original.get(k);
                  const row=existing&&pattern.includes('?')&&pattern.split(' ').length===2?
                    existing:validRow(value,value,'clause-mirror',false);
                  if(!row)continue;
                  row.mirrorEvidence={...row.mirrorEvidence,grammar:row===existing?'lexical pair':pattern,merit,reading:'structural draft'};
                  fresh.push(row);seen.add(k);
                }
                rows=rows.filter(r=>!seen.has(unique(r.value))&&!excluded.has(unique(r.value)));
                const start=fresh.length>24?((explore?.batch??0)*18)%fresh.length:0;
                const ordered=[...fresh.slice(start),...fresh.slice(0,start)];
                rows.splice(6,0,...ordered.slice(0,24));
                rows.push(...ordered.slice(24));
                trace.clauses={...stats,admitted:fresh.length,start};
                if(fresh.length)delete trace.structuralFallback;
              }
            }
            if(process.env.LI_READING==='images'&&mode==='hybrid'&&(!q.mirrorMode||q.mirrorMode==='sentence')&&subjectWords(preferences,c).length){
              await lexicon.prepare(['esdb','specialist']);
              clauseIndex??=clauseSearch(lexicon);
              await imageSearch({preferences,c,ask,meaning,validate:validRow,rows,search:clauseIndex,reversible,lexicon,trace,warnings,offset:explore?.batch??0});
            }
            expandCentre();
            await order((mode!=='baseline'||['sentence','poetry'].includes(q.mirrorMode))&&!trace.structuralFallback);
            trace.reviewed=rows.filter(r=>Number.isFinite(r.mirrorEvidence.margin)).length;
            trace.suggestions=rows.filter(r=>r.mirrorEvidence.reading==='suggestion').length;
            poolScope=trace.structuralFallback?'verified segmentation with possible names or abbreviations':trace.scope;
            return;
          }
          const theme=wordsOf(q.text).map(w=>w.toLowerCase());
          const tokens=[...new Set([...(c.requiredWords??[]),...theme])].filter(w=>/^[a-z]{2,}$/i.test(w)&&lexicon.searchRecord(w.toLowerCase()));
          const mirrors=tokens.flatMap(w=>{
            const rev=[...w].reverse().join('');
            if(!lexicon.searchRecord(rev))return [];
            return [w===rev?w:w+' '+rev,...tokens.filter(k=>k!==w&&k===[...k].reverse().join('')).map(k=>w+' '+k+' '+rev)];
          });
          rows.push(...mirrors.map(p=>validRow(p,p,'lexical-mirror')).filter(Boolean));
          const constructed=mirrorDrafts(c.requiredWords??[],theme,key=>{
            const record=lexicon.searchRecord(key);
            return record&&{surface:record.surface,frequency:lexicon.frequency(key)};
          });
          rows.push(...constructed.filter(p=>!mirrors.includes(p)).map(p=>validRow(p,p,'segmented-mirror')).filter(Boolean));
        }
        if(mode!=='baseline'&&!rows.length){
          if(kind==='slogan'&&c.excludeLetters){
            const illegal=(c.requiredWords??[]).find(w=>[...c.excludeLetters.toLowerCase()].some(ch=>w.toLowerCase().includes(ch)));
            if(illegal){stages.constraintConflict={rules:['requiredWords','excludeLetters'],word:illegal};return}
            if(process.env.LI_COPY_DECODER==='hints'){
              const hint=await copyHints(payload.brief,c,lexicon,meaning);
              payload.permittedThemeWords=hint;stages.copyHints=hint;
            }
          }
          const targets=c.syllablesPerLine;
          if(verse)await compose('verse');
          else if(kind==='slogan'&&c.excludeLetters){
            const decoder=process.env.LI_COPY_DECODER??'adaptive';
            if(decoder!=='lexical')await compose('constrained_copy');
            if(decoder==='adaptive'){
              await lexicon.load('core');
              const known=rows.filter(r=>!spellingGaps(r.value,payload.brief,c,lexicon).length);
              stages.copyRepair={original:rows.length,recognized:known.length,requested:known.length<2};
              if(known.length<2&&!warnings.length)await compose('lexical_copy');
            }else if(decoder==='lexical'||decoder==='combined')await compose('lexical_copy');
          }else if(kind==='slogan'&&c.maxWords<=6&&!c.maxChars&&!c.positions?.length){
            await compose('compact_copy');
            if(process.env.LI_TIGHT_POSTER!=='legacy'&&!warnings.length)stages.shortPoster={original:rows.length};
          }else if(kind==='slogan'&&process.env.LI_CAMPAIGN!=='legacy'&&!c.maxChars&&!c.positions?.length&&(c.maxWords??8)>6){
            stages.campaign=process.env.LI_CAMPAIGN==='series'?'series':'poster';
            if(process.env.LI_CAMPAIGN==='concept')stages.campaign='concept';
            if(process.env.LI_CAMPAIGN==='source')stages.campaign='source';
            await compose(stages.campaign==='source'?'studio/source_copy':stages.campaign==='series'?'studio/poster_series':stages.campaign==='concept'?'studio/concept_copy':'studio/campaign');
            if(stages.campaign==='poster'&&payload.placement&&['anchored','situated','dispatch','context'].includes(process.env.LI_MESSAGE)){
              const pool=supplementalDraft(rows,q.text,c.requiredWords);
              stages.placement.supplement=pool;
              if(process.env.LI_MESSAGE==='situated'&&rows.length>=5&&pool.openings>=3&&pool.best>=1){
                pool.skipped=pool.reason;
                pool.reason=null;
              }
            }
            if(stages.campaign==='poster'&&payload.placement&&(['leads','leadscore','diverse','varied'].includes(process.env.LI_MESSAGE)||
               stages.placement.supplement?.reason||
               (process.env.LI_MESSAGE==='blend'&&c.requiredWords?.length&&
                new Set(rows.map(r=>wordsOf(r.value.toLowerCase())[0])).size<=2))&&!warnings.length){
              const before=rows.length;
              if(process.env.LI_MESSAGE==='context'&&before>=6&&stages.placement.supplement?.reason==='repeated openings')payload.enough=true;
              await compose(['diverse','varied'].includes(process.env.LI_MESSAGE)?'campaign-alternatives':'campaign-leads');
              stages.placement.leads={retained:rows.length-before,primary:before};
            }
            if(['dispatch','context'].includes(process.env.LI_MESSAGE)&&payload.placement==='onsite'&&stages.campaign==='poster'&&!author&&!warnings.length){
              const action=instructionFrom(q.text);
              if(action&&!sloganSeeds.has(action)){
                const candidate=validRow(action,action,'source-instruction',false);
                stages.placement.sourceInstruction={attempted:true,admitted:Boolean(candidate)};
                if(candidate)rows.push(candidate);
              }
            }
            if(!rows.length&&!warnings.length)await compose('short_copy');
          }else await compose(kind==='slogan'?'short_copy':'compose');
          if(verse&&originalVerse&&!rows.length&&c.rhymeScheme&&process.env.LI_VERSE_REPAIR!=='0'){
            const trace=[];
            stages.stanzaRepair={lines:trace};
            try{
              let seeds=[];
              if(process.env.LI_VERSE_REPAIR==='whole'&&c.rhymeScheme.length<=6){
                seeds=await ask('stanza_variants',payload)??[];
                for(const poem of seeds){
                  stages.modelOffered.push(stableId(poem));
                  const row=validRow(poem,poem,'local-model:whole-stanza');
                  if(row){rows.push(row);stages.modelAdmitted.push(row.id)}
                }
                stages.stanzaRepair.seeds=seeds.length;
              }
              const alternatives=await repairStanza({draft:originalVerse,brief:payload.brief,c,lexicon,masked,trace,alternatives:seeds});
              stages.stanzaRepair.count=alternatives.length;
              stages.stanzaRepair.model=masked.state();
              for(const poem of alternatives){
                stages.modelOffered.push(stableId(poem));
                const row=validRow(poem,poem,'local-model:joint-rhyme');
                if(row){stages.modelAdmitted.push(row.id);rows.push(row)}
              }
            }catch(error){
              stages.stanzaRepair.unavailable=error.message;
            }
            if(rows.length>1&&process.env.LI_VERSE_REPAIR!=='lexical'){
              const options=rows.slice(0,10).map(row=>row.value);
              const [preferred]=await ask('select_stanza',{brief:payload.brief,options})??[-1];
              stages.stanzaRepair.preferred=preferred;
              if(Number.isInteger(preferred)&&preferred>=0&&preferred<options.length){
                rows.unshift(...rows.splice(preferred,1));reranked=true;
              }
            }
          }
          if(verse&&!rows.length&&targets&&targets.length<=8&&!warnings.length){
            const lines=[];
            for(const [i,syllables] of targets.entries()){
              const initial=c.acrostic?.[i];
              const options=await ask('verse_options',{brief:payload.brief,previousLines:lines,lineNumber:i+1,
                totalLines:targets.length,syllables,initial,requiredWords:c.requiredWords});
              const check={pronunciations:c.pronunciations,syllablesPerLine:[syllables],...(initial?{acrostic:initial}:{})};
              if(c.excludeLetters)check.excludeLetters=c.excludeLetters;
              if(c.bannedWords)check.bannedWords=c.bannedWords;
              const unique=options?.filter(line=>isText(line,240)&&!lines.includes(line));
              const tested=(unique??[]).map(line=>({line,proof:documentProof(line,check)}));
              if(q.trace)(stages.verseLines??=[]).push({index:i,attempts:tested});
              let next=tested.find(x=>x.proof.state==='pass')?.line;
              if(!next)next=lineFragments(tested,syllables,initial,line=>!lines.includes(line)&&documentProof(line,check).state==='pass');
              if(!next&&syllables<=18&&!warnings.length){
                // Keep a coherent beginning from an actual proposed line. Give
                // the constrained decoder at least two syllables for its ending.
                let prefix='',spent=0;
                for(const t of tested){
                  const terms=t.proof.checks[0].observed.lines[0].terms;
                  if(initial&&!t.line.toLowerCase().startsWith(initial.toLowerCase()))continue;
                  let sum=0;
                  const opening=[];
                  for(const term of terms){
                    if(!term.counts.length||sum+term.counts[0]>Math.max(1,syllables-2))break;
                    sum+=term.counts[0];opening.push(term.word);
                  }
                  if(sum>spent&&sum<syllables){prefix=opening.join(' ');spent=sum}
                }
                const generated=await ask('metered',{...payload,previousLines:lines,singleLine:true,prefix,prefixSyllables:spent});
                next=generated?.find(line=>isText(line,240)&&!lines.includes(line)&&documentProof(line,check).state==='pass');
                if(q.trace)(stages.verseLines.at(-1)).decoder={prefix,spent,options:generated??[]};
              }
              if(!next)break;
              lines.push(next);
            }
            if(lines.length===targets.length){
              const poem=lines.join('\n'),row=validRow(poem,poem,'local-model:verified-lines');
              stages.modelOffered.push(stableId(poem));
              if(row){rows.push(row);stages.modelAdmitted.push(row.id)}
            }
          }
          if(verse&&!rows.length&&targets&&!warnings.length&&targets.length<=8&&Math.max(...targets)<=18)await compose('metered');
          if(verse&&!rows.length&&!warnings.length&&(c.acrostic?.length??targets?.length??c.lineCount??0)<=8)await compose('linewise');
          if(kind==='slogan'&&!rows.length&&!warnings.length&&process.env.LI_TIGHT_COPY!=='0'){
            const tight=c.maxWords||c.maxChars||c.positions?.length||c.minWords||c.requiredWords?.length;
            if(tight){
              const salvage=new Set([...sloganSeeds].flatMap(copyFragments));
              stages.copyFragments={examined:salvage.size,admitted:[]};
              for(const fragment of salvage){
                const row=validRow(fragment,fragment,'local-model:clause',false);
                if(row){rows.push(row);stages.copyFragments.admitted.push(row.id)}
              }
              if(!rows.length&&!c.excludeLetters)await compose('lexical_copy');
            }
          }
          if(kind==='slogan'&&!rows.length&&!warnings.length)await compose('compose');
          if(kind==='slogan'&&rows.length){
            await lexicon.load('core');
            const needsRevision=rows.every(row=>reviewCopy(row).length||spellingGaps(row.value,payload.brief,c,lexicon).length);
            if(needsRevision&&!warnings.length&&process.env.LI_COPY_DECODER!=='prior'){
              const before=rows.length;
              const drafts=rows.slice(0,4).map(row=>row.value);
              const options=await ask('tight_rewrite',{...payload,drafts});
              const seen=new Set(rows.map(row=>row.value));
              const alternatives=new Set([...drafts,...(options??[])].flatMap(line=>[line,...copyFragments(line)]));
              for(const option of alternatives){
                if(seen.has(option)||!isText(option,240)||wordsOf(option).length<2)continue;
                const row=validRow(option,option,'local-model:revision',false);
                if(!row)continue;
                rows.push(row);
                stages.modelAdmitted.push(row.id);
              }
              stages.revision={before,examined:alternatives.size,added:rows.length-before,proposed:options??[]};
              stages.modelOffered.push(...[...alternatives].map(stableId));
            }
            if(c.maxWords===1){
              await lexicon.prepare(['esdb','specialist']);
              const lookup=grammarLexicon(lexicon);
              const actions=new Set();
              for(const match of payload.brief.matchAll(/\bto\s+([a-z]+)\b/gi)){
                const key=match[1].toLowerCase();
                const base=lookup({key,surface:key}).verbs.some(v=>['base','infinitive'].includes(v.morphology?.verbForm));
                if(!base||!lexicon.searchRecord(key))continue;
                const value=key[0].toUpperCase()+key.slice(1);
                const row=validRow(value,value,'brief-action');
                if(row&&!actions.has(key)){actions.add(key);rows.push(row)}
              }
              stages.actions=[...actions];
            }
            if(stages.shortPoster&&!warnings.length&&c.maxWords>1){
              const count=rows.length;
              await compose('studio/headline');
              stages.shortPoster.added=rows.length-count;
            }
            rows=await orderCopy(rows,payload.brief,c,lexicon,meaning,ask);
            if(stages.shortPoster){
              rows=await condensedReview(rows,payload.brief,c,ask,stages);
              reranked=true;
            }
            if(stages.campaign){
              rows=await posterReview(rows,payload.brief,ask,stages,c,q.text);
              reranked=Boolean(stages.poster?.reviewed);
              if(stages.poster?.status==='skipped')warnings.push({stage:'poster',message:stages.poster.reason});
              if(!rows.length&&stages.poster?.heldForReview.length)warnings.push(heldNotice(stages.poster.heldForReview,c.requiredWords));
            }
          }
        }
      }
    });
    // Keep the provenance and score of the highest-ranked occurrence.
    if(kind==='slogan')for(const row of rows)if(row.copyEvidence)row.copyEvidence.form= headlineFeatures(row.value);
    const ranked=new Map();
    for(const row of rows)if(!ranked.has(row.id))ranked.set(row.id,row);
    rows=[...ranked.values()];
    if(q.brief&&exactSlot&&mode!=='baseline'&&kind!=='palindrome'&&process.env.LI_DIRECTION_ORDER==='joint'){
      rows=await orderForDirection(rows,q.brief,meaning,stages);
      if(stages.direction?.status==='unavailable')warnings.push({stage:'direction',message:stages.direction.message});
    }
    if(explore)rows=rows.filter(keepUnseen);
    if(author&&['poetry','acrostic'].includes(kind)&&mode!=='baseline'){
      rows=await verseDirection(rows,{brief:author},ask,stages);
      if(stages.verseDirection?.reviewed>1)reranked=true;
    }
    const display=publicRows(rows.slice(0,page?.size??limit));
    if(kind==='words'&&q.meaning&&display.length){
      await lexicon.prepare(['wordfreq','esdb','specialist']);
      for(const row of display)row.wordEntry=summarize(lexicon,row.value,wf.pos?.trim());
    }
    const state=phoneticState==='unverified'?'unverified':warnings.length?'fallback':rows.length?'ok':'empty';
    return {state,empty:!rows.length,...(explore?{exploration:{batch:explore.batch,lens:explore.lens,excluded:stages.explore.avoided.length}}:{}),feasibility:feasible,emptyReason:rows.length?null:stages.explore?.avoided.length?'no-new-verified-candidate':feasible.state==='conflict'?'fixed-conflict':phoneticState==='unverified'?'missing-evidence':warnings.length?'unavailable':'no-verified-candidate-in-search',studio:kind,mode,limit:page?.size??limit,poolScope,candidates:display,total:page?.total??rows.length,...(page?{page}:{}),
      descriptionSource:stages.task?.kind==='meaning'?stages.task.input:null,
      model:{...runtimeModel.state(),used:modelUsed,reranked},warnings,
      ...(q.trace?{trace:{lexical:traces,baselineHead,...stages,fullRanking:rows.map(r=>r.id),apiDisplay:display.map(r=>r.id)}}:{})};
  }
  return {recommend:observedRecommend(recommend),compare:q=>comparePassages(q,relation),prepareBest(withModel,method){if(withModel){if(method==='guided'||method==='masked')masked.prime();if(method!=='masked')model.prime()}return studio.prepareBest()},close(){subjectParser?.close();forms?.close();relation.close();span.close();meaning.close();masked.close();model.close()},capabilities:()=>({version:'1.2',extensions:{routing:true,phraseSlotMeaning:true,creativePolicy:['original','sentence'],browse:{sort:['frequency','alphabetical'],scope:['ordinary','all']},mirrorMode:['form','sentence','poetry'],maxMirrorGaps:6,explore:true,sloganPlacements:['standalone','onsite','brand'],compositionPolicies:{mirror:process.env.LI_READING??'original',projectedGaps:process.env.LI_DIALOGUE==='1',poster:process.env.LI_MESSAGE??'original'}},nounRules:process.env.LI_NOUN_RULES!=='0',formChecker:forms?'private-pipe':process.env.LI_LT_PORT?'explicit-loopback':'unavailable',studios,textFields,wordFields,span:'UTF-16 [start,end)',localOnly:true,model:model.state(),providers:{harper:Boolean(linter),parser:Boolean(subjectParser),languageTool:Boolean(forms)},checkerLifecycle:subjectParser?.state(),masked:masked.state(),relation:relation.state(),spanModel:span.state(),meaning:meaning.state(),
    wordPOS:['ADJ','ADV','AUX','COMPL','CONJ','DET','INTJ','NOUN','ADP','PRON','PROPN','VERB'],modes:['baseline','hybrid','rerank','contrast','focused','infill','masked','span','span-rerank','context','guided'],routes:['compare','recommend','verify','evaluate','dictionary','interpret','capabilities'],shortlist:16,proposals:8}),
    async verify(q){
      fields(q,['studio','text','constraints','filters','word','selection','browse']);
      if(typeof q.text!=='string'||q.text.length>8000)err('text');
      const {c,wf}=configFor(q);
      if(Object.keys(wf).length){
        if(typeof q.word!=='string'||!q.word.trim())err('word required for word filters');
        if(q.selection){
          const slot=writingSlot({text:q.text,selection:narrowSelection(q.text,q.selection)});
          if(slot.previous!==q.word)err('word must equal selected text');
        }else if(q.text!==q.word)err('provide exact word selection in the document');
      }
      await prepareProof(c);
      if(q.browse!==undefined){if(q.studio!=='words')err('browse requires words');browseSettings(q.browse)}
      const doc=locateForm(q.text,documentProof(q.text,c)),word=await checkWord(q.word,wf,soundsFor(c.pronunciations),q.browse!==undefined);
      const parts=q.text.split('◇'),feasible=feasibility(c,parts.length===2?{left:parts[0],right:parts[1]}:null);
      if(q.studio==='palindrome'&&parts.length>2&&parts.length<=7&&!/[\p{L}\p{M}\p{N}’'-]◇|◇[\p{L}\p{M}\p{N}’'-]|◇◇/u.test(q.text))
        amendFeasibility(feasible,q.text,c);
      return {state:doc.state==='fail'||word.state==='fail'?'fail':doc.state==='pending'||word.state==='pending'?'pending':(word.state==='unverified'||doc.state==='unverified')?'unverified':'pass',document:doc,word,feasibility:feasible};
    },
    async evaluate(q){
      fields(q,['text','constraints','profile']);
      if(!isText(q.text,1600)||!['checker','writing'].includes(q.profile??'checker'))err('text or profile');
      const c=constraints(q.constraints);await prepareProof(c);
      const {check,writing,calls}=await writingChecks(studio,q,linter);
      const issues=check.issues;
      return {state:issues.length?'findings':q.text.includes('◇')?'pending':(check.harper!=='available'||[check.subjectParser,check.formChecker].some(s=>s!=='available'))?'partial':'no-issue',
        spanUnit:'UTF-16 [start,end)',constraint:locateForm(q.text,documentProof(q.text,c)),diagnostics:{...check,calls,...evidenceFor(check,q.text)},
        writing,overallScore:null};
    },
    async interpret(q){
      fields(q,['text','selection']);
      if(!isText(q.text,1600))err('text');
      if(!q.selection)return {state:'needs-selection',readings:[],spanUnit:'UTF-16 [start,end)'};
      const {start,end}=narrowSelection(q.text,q.selection),word=q.text.slice(start,end);
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>q.text.length||
        !/^[a-z]+(?:['’-][a-z]+)*$/i.test(word)||/[a-z'’-]/i.test(q.text[start-1]??'')||/[a-z'’-]/i.test(q.text[end]??''))err('select one complete English word');
      const entry=await studio.dictionary({text:word});
      const seen=new Set();
      const readings=entry.senses.filter(s=>!seen.has(s.id)&&seen.add(s.id)).map(s=>({
        senseId:s.id,reading:s.definition.join(' / '),pos:s.pos,source:s.source,quote:word,span:[start,end],viaLemma:s.viaLemma??null
      }));
      const choices=readings.slice(0,24);
      const base={readings,model:model.state(),spanUnit:'UTF-16 [start,end)',compared:0,preferredSenseId:null};
      if(q.text.includes('◇'))return {...base,state:'pending'};
      if(!readings.length)return {...base,state:'no-record'};
      if(readings.length===1)return {...base,state:'single-listed'};
      const methods={gloss:glossMatch,choice:senseChoice,alternatives:senseAlternatives};
      const method=methods[process.env.LI_SENSE_METHOD??'alternatives'];
      if(method){
        try{
          const result=await method({text:q.text,start,end,readings,meaning,model});
          return {...base,...result,model:model.state()};
        }catch(e){return {...base,state:'fallback',reason:e.message,model:model.state()}}
      }
      try{
        const [n]=await model.ask('sense',{draft:q.text,selectedSurface:word,selection:[start,end],
          senses:choices.map((s,i)=>[i+1,s.pos,s.reading.slice(0,250)])});
        if(!Number.isInteger(n)||n<0||n>choices.length)throw Error('invalid sense index');
        if(!n)return {...base,state:'ambiguous',compared:choices.length,model:model.state()};
        const preferred=choices[n-1];
        return {...base,state:'tentative',compared:choices.length,preferredSenseId:preferred.senseId,
          readings:[preferred,...readings.filter(s=>s!==preferred)],model:model.state()};
      }catch(e){return {...base,state:'fallback',reason:e.message,model:model.state()}}
    },
    async dictionary(q){
      fields(q,['text']);const entry=await studio.dictionary(q);
      return {...entry,lexicalMorphology:lexicon.morphology(entry.key),...await dictionaryExtras(entry,studio,lexicon)};
    }
  };
}
