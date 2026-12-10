// SPDX-License-Identifier: AGPL-3.0-only
import {createConstraintPlan, createSearchCandidate} from '../engine/constraints/interfaces.mjs';
import {searchBestFallback,searchWords} from '../engine/search/search-results.mjs';
import {createEvaluator, morphologicalModule, tokenize} from '../engine/evaluation/index.mjs';
import {openExternalLexicon} from '../engine/data/load-external-node.mjs';
import {contextEvidence, openExampleIndex} from './wordnet.mjs';
import {grammarLexicon, inspectGrammar} from './grammar.mjs';
import {dictionaryEntry} from './dictionary.mjs';
import {functionWordUsage} from './function-words.mjs';
import {openLexicalTools} from '../engine/data/load-lexical-tools-node.mjs';
import {frequencyModule, initialAgreement, mirrorConstraint, productProfiles, spellingEvidence, structureModule} from './diagnostics.mjs';

import {scopedLint,groupIssues,scopedAgreement} from './scoped-diagnostics.mjs';
import {openPassageIndex, propose, contextualRank} from './passage-context.mjs';

export class InputError extends Error {}
const gap = '◇';
const singleWord = /^[a-z]+(?:['’-][a-z]+)*$/i;
const orthography = {caseSensitive:false,periodSensitive:true};
const textOf = (input, max=1600) => {
  if (typeof input!=='string' || !input.trim() || input.length>max) throw new InputError('text');
  return input;
};
const read = (inputs, name) => {
  const value = inputs[name];
  if (value===undefined || value==='') return '';
  if (typeof value!=='string' || value.length>80) throw new InputError('filter');
  return value.trim();
};
export function wordConstraints(inputs={}) {
  if (!inputs || typeof inputs!=='object' || Array.isArray(inputs)) throw new InputError('filter');
  const rules=[];
  const add=(kind,params)=>rules.push({schemaVersion:'0.1.0',scope:'word',strength:'hard',id:kind,kind,params});
  const spelling = {prefix:'startsWith',suffix:'endsWith',contains:'contains',excludes:'excludes',pattern:'pattern'};
  for (const [name,kind] of Object.entries(spelling)) {
    const text=read(inputs,name);
    if (text) add(kind,{text,orthography});
  }
  const pos=read(inputs,'pos');
  if (pos) add('pos',{tags:[pos]});
  for (const [name,kind] of [['anagram','anagram'],['letters','letterPool']]) {
    const letters=read(inputs,name);
    if (letters) {
      if (!/^[a-z]+$/i.test(letters)) throw new InputError('letters');
      add(kind,{letters,orthography});
    }
  }
  const min=read(inputs,'min'),max=read(inputs,'max');
  if (min || max) {
    if ([min,max].some(v=>v && (!/^\d+$/.test(v) || Number(v)>80))) throw new InputError('length');
    const low=Number(min),high=max ? Number(max) : 80;
    if (low>high) throw new InputError('length');
    add('length',{min:low,max:high,unit:'codePoints'});
  }
  return rules;
}

export function writingSlot(input) {
  const text=textOf(input.text);
  const selection=input.selection;
  if (selection) {
    const {start,end}=selection;
    if (![start,end].every(Number.isSafeInteger) || start<0 || end>text.length || start>=end ||
        !singleWord.test(text.slice(start,end)) ||
        /[a-z'’-]/i.test(text[start-1]??'') || /[a-z'’-]/i.test(text[end]??'') || text.includes(gap)) {
      throw new InputError('selection');
    }
    return {left:text.slice(0,start),right:text.slice(end),previous:text.slice(start,end)};
  }
  const parts=text.split(gap);
  if (parts.length!==2 || /[a-z'’-]$/i.test(parts[0]) || /^[a-z'’-]/i.test(parts[1])) throw new InputError('gap');
  return {left:parts[0],right:parts[1],previous:null};
}

const contextStrength = evidence => {
  const count=(key,weight)=>weight*Math.log1p(evidence[key]??0);
  return (count('before',0.25)+count('after',0.25)+count('across',1.25)+
    count('widerLeft',1.15)+count('widerRight',1.15)+count('start',1.25)+count('end',1.25))/8;
};

export function rankFillings(rows, {omit=[], preference='familiar'}={}) {
  const weighted = row => {
    const features = {
      context:0.85*contextStrength(row.context),
      frequency:row.zipf===null || preference==='neutral' ? 0 :
        0.10*(preference==='uncommon' ? 1-(row.zipf-1)/8 : (row.zipf-1)/8),
      agreement:row.agreement==='satisfied' ? 0.10 : row.agreement==='violated' ? -0.55 : 0,
      repetition:row.repeated ? -0.08 : 0,
      syntax:0.35*Number(Boolean(row.syntax?.support.length))-0.38*Number(Boolean(row.syntax?.issues.length))
    };
    const score=Object.entries(features).reduce((sum,[id,value])=>sum+(omit.includes(id)?0:value),0);
    return {...row, features, score};
  };
  return rows.map(weighted).sort((a,b)=>b.score-a.score || a.word.localeCompare(b.word,'en'));
}

const fillText = (left,fill,right,preserveDraft) => {
  const normalized=fill.replace(/(^| )i(?= |$)/gu,'$1I');
  const word=!left.trim() && right.trim() ? normalized[0].toUpperCase()+normalized.slice(1) : normalized;
  return left+word+(!preserveDraft&&/^[ \t]+[,.!?;:]/u.test(right)?right.trimStart():right);
};
const rankPass = check => check.disposition==='retain-verified';
const optionalPack = (lexicon,name) => lexicon.load(name).then(()=>true,()=>false);

export async function createStudio({lexicon:provided, linter=null, subjectParser=null, formChecker=null, arm='A', bestArm=arm, indexedPrefix=false, onTrace=null, scopedGrammar=false, scopedCompletion=false, strictRelative=false, guardedRelative=false,preserveDraft=false,sourceBoundWordChecks=false}={}) {
  const lexicon=provided ?? await openExternalLexicon({legacy:null});
  if (![arm,bestArm].every(value=>['A','B','C','D'].includes(value))) throw new Error('Unknown candidate experiment arm');
  let passageIndex;
  function preparePassages() {
    return passageIndex ??= openPassageIndex().catch(error=>{passageIndex=null;throw error;});
  }
  async function passage(left,right,variant) {
    if(variant==='A') return new Map();
    return (await preparePassages())(left,right);
  }
  function finish(rows,scores,limit,trace,variant) {
    const ranked=(variant==='B'||variant==='D')?contextualRank(rows,scores):rows;
    if(trace) onTrace({...trace,ranking:ranked.map(r=>r.word)});
    return ranked.slice(0,limit);
  }
  const grammarPacks=()=>lexicon.prepare(['esdb','specialist','syntax','cmudict']);
  const grammarLookup=()=>grammarLexicon(lexicon);

  async function lint(text) {
    if(scopedGrammar) return scopedLint(text,linter);
    if (!linter) return {status:'unavailable',issues:[]};
    if (text.includes(gap)) return {status:'pending',issues:[]};
    try { return {status:'available',issues:(await linter(text)).map(issue=>({...issue,engine:'Harper'}))}; }
    catch { return {status:'error',issues:[]}; }
  }

  async function additionalChecks(text, preview=false) {
    const [harper,parser,forms]=await Promise.all([lint(text),
      scopedGrammar && subjectParser ? subjectParser(text,preview) : null,
      scopedGrammar && formChecker ? formChecker(text) : null]);
    if (forms?.status==='available' && parser?.windows?.length) {
      const lookup=grammarLookup();
      for (const window of parser.windows) {
        if (forms.issues.some(issue=>issue.start===window.target && issue.end===window.target+window.length)) continue;
        const surface=text.slice(window.target,window.target+window.length);
        const readings=lookup({surface,key:surface.toLowerCase()});
        if (readings.verbs.some(r=>r.morphology?.tense==='past')) continue;
        const match=await formChecker(text.slice(window.start,window.end)+'.');
        if(match.status!=='available') {forms.status='partial';continue;}
        for (const issue of match.issues) {
          const start=window.start+issue.start,end=window.start+issue.end;
          if(start!==window.target || end!==window.target+window.length) continue;
          forms.issues.push({...issue,start,end,evidence:{...issue.evidence,
            scope:[window.start,window.end],governor:window.governor,subject:window.subject,
            parser:'en_core_web_sm@3.8.0',method:'isolated indicative complement'}});
        }
      }
    }
    return {harper,parser,forms};
  }

  async function structural(context) {
    const local=structureModule(context);
    const grammar=inspectGrammar(context.text,grammarLookup(),{scoped:scopedGrammar,strictRelative,guardedRelative});
    const {harper,parser,forms}=await additionalChecks(context.text);
    const hasEvidence=local.status==='available' || grammar.issues.length>0 ||
      grammar.support.length>0 || harper.status==='available' || harper.runs?.some(r=>r.status==='available');
    return {...local,status:hasEvidence?'available':local.status,
      applicability:hasEvidence?{status:'applicable',scope:'local-grammar-and-lint',
        reason:'Local syntax observations and optional Harper run'}:local.applicability,
      reason:'Bounded grammar rules; Harper '+harper.status+'.',
      evidence:scopedGrammar?[scopedAgreement(local.evidence[0],context.text),...groupIssues([...grammar.issues,...harper.issues,...(parser?.issues??[]),...(forms?.issues??[])]),
        ...(parser?[{observation:'subject-parser',status:parser.status}]:[]),
        ...(forms?[{observation:'local-form-checker',status:forms.status}]:[]),
        ...grammar.support.map(r=>({...r,observation:'support'})),{observation:'lint-runs',runs:harper.runs}]:
        [...local.evidence,...grammar.issues,...harper.issues],
      provenance:[...local.provenance,{id:'rever:local-grammar',version:scopedGrammar?'3-advisory':'2'},
        ...(harper.status==='available'||harper.runs?.some(r=>r.status==='available')?[{id:'harper.js',version:'3.2.0'}]:[])],
      rawMetrics:harper.status==='available'?
        [{id:'harper-flags',value:harper.issues.length,unit:'count',direction:'lower'}]:[]};
  }

  function inspectCandidate(left, word, right, lookup) {
    const text=fillText(left,word,right,preserveDraft);
    const inWindow=evidence=>evidence.from<left.length+word.length && evidence.to>left.length;
    const {issues,support}=inspectGrammar(text,lookup,{forCompletion:true,scoped:scopedCompletion,strictRelative,guardedRelative});
    if(scopedCompletion) {
      const relevant=issues.filter(inWindow).map(issue=>{
        // Reject only the independently attested initial indicative pair.
        const fixed=issue.id==='subject-agreement' && initialAgreement(text,lexicon)==='violated' &&
          issue.from===text.search(/\S/);
        return fixed?issue:{...issue,severity:'review',interpretation:issue.interpretation??'possible alternative reading'};
      });
      return {text,syntax:{issues:relevant,support:support.filter(inWindow),span:[left.length,left.length+word.length],
        harper:'not-run',scope:'rules whose dependency overlaps the insertion'}};
    }
    return {text,syntax:{issues:issues.filter(inWindow),support:support.filter(inWindow)}};
  }
  function morphological(context) {
    const base=morphologicalModule(context);
    if (typeof lexicon.morphology!=='function') return base;
    const evidence=base.evidence.map(item=>({...item,reviewedMorphology:lexicon.morphology(item.token.surface)}));
    return {...base,evidence};
  }
  const evaluator=createEvaluator({lexicon,modules:{structural,morphological,frequency:frequencyModule}});
  let wordnet;
  let common;
  const examples = () => wordnet ??= openExampleIndex().catch(error=>{wordnet=null; throw error;});
  const available = () => optionalPack(lexicon,'wordfreq');
  const planFor = (rules, id='word') => {
    try { return createConstraintPlan({id:'product-word',targets:[{id,constraints:rules}]}); }
    catch { throw new InputError('constraint'); }
  };

  const recordFor=sourceBoundWordChecks?lexicon.wordConstraintRecord:undefined;
  async function findWords(input) {
    const rules=wordConstraints(input.filters);
    if (!rules.length) throw new InputError('filterRequired');
    planFor(rules);
    const result=await searchWords({lexicon,constraints:rules,recordFor,maxResults:150});
    return {...result,candidates:result.candidates.map(({text,check})=>({word:text,verified:rankPass(check)}))};
  }

  function prepareCommon(){
    common ??= [...lexicon.candidateKeys()].map(word=>({word,zipf:lexicon.frequency(word)}))
        .filter(row=>row.zipf!==null).sort((a,b)=>b.zipf-a.zipf).slice(0,250).map(row=>row.word);
  }
  async function prepareBest(){
    const [,frequencyAvailable]=await Promise.all([examples(),available(),lexicon.load('core'),grammarPacks(),bestArm==='A'?null:preparePassages()]);
    if(frequencyAvailable)prepareCommon();
  }

  async function best(input, omit=[], offered=null, limit=16) {
    const {left,right,previous}=writingSlot(input);
    const rules=wordConstraints(input.filters);
    const plan=rules.length ? planFor(rules) : null;
    const [index, frequencyAvailable] = await Promise.all([examples(),available(),
      lexicon.load('core'),grammarPacks()]);
    const context=contextEvidence(index,left,right);
    const scoped = new Set(offered ?? context.fillings);
    const trace=onTrace?{sources:{[offered?'model':'context']:[...scoped]},hard:[],excluded:[]}:null;
    if (frequencyAvailable && !offered) {
      prepareCommon();
      if(trace) trace.sources.common=common;
      for (const word of common) scoped.add(word);
    }
    // Character filters can ask for an unseen word. Search the actual core inventory as a fallback.
    if (rules.length && !offered) {
      const fallback=await searchBestFallback({lexicon,constraints:rules,recordFor,maxResults:500},indexedPrefix);
      if(trace) trace.sources.filter=fallback.candidates.map(r=>r.text.toLowerCase());
      for (const row of fallback.candidates) scoped.add(row.text.toLowerCase());
    }
    const expand=bestArm==='C'||bestArm==='D';
    const scores=await passage(left,right,bestArm);
    const proposals=expand&&!offered?propose(scores,'best'):[];
    if(trace) trace.sources.passage=proposals;
    for(const key of proposals) scoped.add(key);
    const contextKeys=new Set(tokenize(left+' '+right).map(t=>t.key));
    const candidates=[];
    const lookup=grammarLookup();
    let blocked=0;
    const needsReadings=rules.some(rule=>rule.kind==='pos');
    const prefix=indexedPrefix && rules.find(rule=>rule.kind==='startsWith')?.params.text;
    const foldedPrefix=prefix && prefix.normalize('NFC').toLowerCase().normalize('NFC');
    for (const key of scoped) {
      if (key===previous?.toLowerCase()) continue;
      const record=lexicon.searchRecord(key);
      if (!record) continue;
      // Reject a proven spelling mismatch before allocating lexical readings for a POS conjunction.
      if (foldedPrefix && !record.surface.normalize('NFC').toLowerCase().normalize('NFC').startsWith(foldedPrefix)) continue;
      if (plan) {
        const candidate=createSearchCandidate({id:'core:'+key,surface:record.surface,
          record:needsReadings?(recordFor?recordFor(record.surface):lexicon.get(record.surface)):null,provenance:{source:'core',reference:key}});
        if (!rankPass(plan.inspectCandidate({targetId:'word',candidate}))) continue;
      }
      const word=record.surface;
      trace?.hard.push(word);
      const {text,syntax}=inspectCandidate(left,word,right,lookup);
      if(syntax.issues.some(issue=>issue.severity==='error')) {blocked++;trace?.excluded.push([word,syntax.issues.map(i=>i.id)]);continue;}
      candidates.push({word,text,syntax,context:context.inspect(word),zipf:lexicon.frequency(word),
        agreement:initialAgreement(text,lexicon),repeated:contextKeys.has(key),verified:true});
    }
    return {candidates:finish(rankFillings(candidates,{preference:input.preference,omit}),scores,limit,trace,bestArm),
      considered:candidates.length+blocked,blocked,frequencyAvailable,scope:expand?'wordnet-examples-common-filter-and-passage':'wordnet-examples-and-bounded-fallback',
      contextVersion:index.version,previous};
  }

  async function phraseFinder(input, creative=false, limit=20, offered=null) {
    const index=await examples();
    if (!input.text?.includes(gap) && !creative) {
      const query=textOf(input.text,80).trim().toLowerCase();
      const candidates=index.phrases.filter(phrase=>phrase.includes(query));
      if(onTrace)onTrace({sources:{phraseLookup:candidates},hard:candidates,excluded:[],ranking:candidates});
      return {candidates:candidates.slice(0,limit===Infinity?Infinity:30).map(word=>({word})),total:candidates.length};
    }
    const {left,right}=writingSlot(input);
    await grammarPacks();
    const lookup=grammarLookup();
    const context=contextEvidence(index,left,right);
    const keyword=read(input,'keyword').toLowerCase();
    const min=creative ? Number(read(input,'minWords')||1) : 2;
    const max=creative ? Number(read(input,'maxWords')||80) : 80;
    if (!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<1||max<min||max>80) throw new InputError('length');
    const fillPattern=read(input,'fillPattern');
    const plan=fillPattern ? planFor(wordConstraints({pattern:fillPattern})) : null;
    const candidates=[];
    let blocked=0;
    const expand=arm==='C'||arm==='D';
    const scores=await passage(left,right,arm);
    const proposals=expand&&!offered?propose(scores,creative?'creative':'phrase'):[];
    const trace=onTrace?{sources:offered?{model:offered}:{context:[...context.fillings],passage:proposals},hard:[],excluded:[]}:null;
    for (const word of new Set(offered??[...context.fillings,...proposals])) {
      const size=tokenize(word).length;
      if (!creative && size<2) continue;
      const text=fillText(left,word,right,preserveDraft);
      const tokens=tokenize(text);
      if (creative && (tokens.length<min || tokens.length>max)) continue;
      if (keyword && !tokens.some(t=>t.key===keyword)) continue;
      if (plan && !rankPass(plan.inspectCandidate({targetId:'word',candidate:createSearchCandidate({id:word,surface:word,provenance:{source:'wordnet',reference:word}})}))) continue;
      trace?.hard.push(word);
      const evidence=context.inspect(word);
      const {syntax}=inspectCandidate(left,word,right,lookup);
      if((!offered && context.needsEdge && !evidence[context.needsEdge]) ||
          syntax.issues.some(issue=>issue.severity==='error'||(!scopedCompletion && issue.id==='subject-fragment'))) {blocked++;trace?.excluded.push([word,[...(!offered && context.needsEdge && !evidence[context.needsEdge]?['unattested-edge']:[]),...syntax.issues.map(i=>i.id)]]);continue;}
      candidates.push({word,text,syntax,context:evidence,score:contextStrength(evidence)-0.38*Number(Boolean(syntax.issues.length))});
    }
    candidates.sort((a,b)=>b.score-a.score || a.word.localeCompare(b.word,'en'));
    return {candidates:finish(candidates,scores,limit,trace,arm),total:candidates.length,blocked,scope:expand?'wordnet-examples-and-passage':'wordnet-examples'};
  }

  let dictionaryTools;
  async function dictionary(input) {
    const key=textOf(input.text,80).trim();
    dictionaryTools ??= openLexicalTools({base:lexicon,withSupplement:false}).catch(error=>{dictionaryTools=null;throw error;});
    const [tools]=await Promise.all([dictionaryTools,
      lexicon.prepare(['wordnet','synsets','cmudict','wordfreq']),lexicon.prepareMorphology()]);
    return dictionaryEntry(key,lexicon,term=>tools.lookup(term,{includeNames:true}).names,functionWordUsage);
  }

  async function evaluate(input, palindrome=false) {
    const text=textOf(input.text);
    const frequencyAvailable=await available();
    await Promise.all([grammarPacks(),lexicon.prepareMorphology?.()]);
    return evaluator.evaluate({text,stage:text.includes(gap)?'partial':'complete',
      profile:palindrome ? productProfiles.palindrome : productProfiles.writing,
      constraintResults:palindrome ? [mirrorConstraint(text)] : [], constraintsVerified:true,
      metadata:{harper:Boolean(linter),mlm:false,pll:false,frequencyAvailable}});
  }

  async function check(input) {
    const text=textOf(input.text,8000);
    await Promise.all([lexicon.load('core'),available(),grammarPacks()]);
    const stage=text.includes(gap)?'partial':'complete';
    const spelling=spellingEvidence(text,lexicon);
    function progressiveHead(nouns) {
      const variants = nouns.filter(r=>r.source==='specialist')
        .flatMap(r=>lexicon.syntax?.(r.eui)?.variants ?? []);
      return variants.length > 0 && !variants.some(v=>v.startsWith('group') || v==='inv' || v==='plur');
    }
    const local=inspectGrammar(text,grammarLookup(),{scoped:scopedGrammar,strictRelative,guardedRelative,
      progressiveHead:input.profile==='writing' ? undefined : progressiveHead});
    const {harper,parser,forms}=await additionalChecks(text,true);
    if(scopedGrammar) return {spelling,harper:harper.status,harperRuns:harper.runs,support:local.support,
      issues:groupIssues([...local.issues,...harper.issues,...(parser?.issues??[]),...(forms?.issues??[])]),
      ...(parser?{subjectParser:parser.status}:{}),...(forms?{formChecker:forms.status}:{}),agreement:scopedAgreement(structureModule({text,stage,lexicon}).evidence[0],text)};
    return {spelling,harper:harper.status,issues:[...local.issues,...harper.issues],
      agreement:structureModule({text,stage,lexicon}).evidence[0]};
  }

  return {prepareBest,findWords,best,phraseFinder,dictionary,evaluate,check};
}
