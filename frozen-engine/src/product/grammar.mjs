// SPDX-License-Identifier: AGPL-3.0-only
import {normalizeReadings} from '../engine/constraints/readings.mjs';

const pronounSubject = new Set(['i','you','he','she','it','we','they']);
const singularSubject = new Set(['he','she','it']);
const modals = new Set(['can','could','may','might','must','shall','should','will','would']);
const determiners = new Set(['a','an','the','my','your','our','their','its']);
const subjectsWithDeterminer=new Set([...determiners,'this','that','these','those',
  'all','both','each','every','few','many','most','no','several','some']);
const prepositions = new Set(['with','from','at','by','without','against','between','behind','beside','near','for','of','to']);
const objectCase = {i:'me',he:'him',she:'her',we:'us',they:'them'};
const demonstratives = {this:'singular',that:'singular',these:'plural',those:'plural'};
const selectsInfinitive = new Set(['afford','agree','aim','arrange','attempt','choose','decide','expect','fail','forget',
  'have','hesitate','hope','intend','learn','like','manage','need','offer','plan','pretend','promise','refuse','remember',
  'seem','tend','try','use','want','wish']);
const auxiliary = {
  am:'be',is:'be',are:'be',was:'be',were:'be',do:'do',does:'do',have:'have',has:'have'
};
const expectedNumber = (subject,verb) => {
  if (auxiliary[verb]==='be') {
    if (['was','were'].includes(verb)) return subject==='i'||singularSubject.has(subject)?'was':'were';
    return subject==='i'?'am':singularSubject.has(subject)?'is':'are';
  }
  if (auxiliary[verb]==='do') return singularSubject.has(subject)?'does':'do';
  return singularSubject.has(subject)?'has':'have';
};

const words = text => [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’‐‑-][\p{L}\p{M}\p{N}]+)*|[◇.!?;:,\n/()[\]"“”]/gu)]
  .map(m=>({surface:m[0],key:m[0].normalize('NFC').toLowerCase(),start:m.index,end:m.index+m[0].length}));
const boundary = token => !token || /^[.!?;:,\n)[\]]$/u.test(token.key);
const nounPos = new Set(['NOUN','PROPN']);
const vowelPhone = /^[A-Z]+[012]$/;
const sentenceStart = (tokens,i) => i===0 || boundary(tokens[i-1]);

export function grammarLexicon(lexicon) {
  const cache = new Map();
  return token => {
    if (!token || !/^\p{L}/u.test(token.key)) return {verbs:[],nouns:[],pos:new Set(),frames:[],phonetics:[]};
    const cacheKey=token.surface===token.surface.toUpperCase() && token.surface.length>1 ? token.surface : token.key;
    if(!cache.has(cacheKey)) {
      const exactCase=cacheKey!==token.key;
      const record=lexicon.get(cacheKey);
      const observations=(record?.analyses??[]).filter(a=>a.source!=='wordnet' &&
        (exactCase ? a.surface===cacheKey : a.surface!==a.surface?.toUpperCase() || a.surface===token.surface));
      const readings=observations.flatMap(entry=>{
        if(entry.source!=='esdb' || !['m0','ms'].includes(entry.rawPos)) return normalizeReadings(entry);
        return entry.pos.map(pos=>{
          const rawPos=pos==='NOUN'?(entry.rawPos==='ms'?'ns':'n0'):(entry.rawPos==='ms'?'vs':'v0');
          return normalizeReadings({...entry,pos:[pos],rawPos})[0];
        });
      });
      const verbs=readings.filter(r=>r.pos.some(pos=>pos==='VERB'||pos==='AUX'));
      const nouns=readings.filter(r=>r.pos.some(pos=>nounPos.has(pos)));
      const pos=new Set(observations.flatMap(r=>r.pos));
      const frames=verbs.filter(r=>r.eui).map(r=>lexicon.syntax?.(r.eui)).filter(Boolean);
      cache.set(cacheKey,{verbs,nouns,pos,frames,phonetics:record?.phonetics??[]});
    }
    return cache.get(cacheKey);
  };
}
const isBase = v => ['base','infinitive'].includes(v.morphology?.verbForm);
const isThird = v => v.morphology?.person==='third' && v.morphology?.tense==='present';
const knownVerb = v => Boolean(v.morphology?.verbForm);
const finite = v => isBase(v) || v.morphology?.verbForm==='finite';
const presentForm = v => isBase(v)||isThird(v);
const pastParticiple = v => v.rawPos==='vn'||v.inflectionAlternative===64;
const hasSubject = (text, token, next) => token && next && /^\s*$/u.test(text.slice(token.end,next.start));
const nounNumbers = nouns => new Set(nouns.flatMap(r=> {
  if (r.morphology?.number) return [r.morphology.number];
  if (r.source==='esdb' && r.rawPos==='n0') return ['singular'];
  return [];
}));
const lexicallyNoun = evidence => evidence.nouns.length>0 || evidence.pos.has('PRON');

// Recognize only a complete, bounded relative and matrix copular predicate.
function relativeMatrix(tokens, start, lookup) {
  const verb=tokens[start];
  if(!lookup(verb).verbs.some(r=>r.morphology?.verbForm==='finite')) return;
  let i=start+1;
  const pred=t=>lookup(t).pos.has('ADJ') || (t?.key.endsWith('ing') && lookup(t).verbs.length);
  const be=t=>['is','are','was','were'].includes(t?.key);
  if(prepositions.has(tokens[i]?.key)) {
    if(!determiners.has(tokens[i+1]?.key) || !lookup(tokens[i+2]).nouns.length) return;
    i+=3;
  } else if(tokens[i]?.key==='that' || determiners.has(tokens[i]?.key)) {
    if(!lookup(verb).frames.some(f=>f.tran?.includes('fincomp(p)'))) return;
    if(tokens[i].key==='that') i++;
    if(!determiners.has(tokens[i]?.key) || !lookup(tokens[i+1]).nouns.length ||
        !be(tokens[i+2]) || !pred(tokens[i+3])) return;
    i+=4;
  }
  if(be(tokens[i]) && pred(tokens[i+1]) && boundary(tokens[i+2])) return tokens[i];
}

// Only divert a relative with evidence for an embedded finite clause. An
// unresolved complement cannot license the legacy first-auxiliary scan.
function complementMatrix(tokens,start,lookup) {
  const key=i=>tokens[i]?.key;
  const aux=i=>key(i)?.replace(/n't$/u,'');
  const old={state:'legacy'};
  const unknown={state:'ambiguous'};
  let selector=start;
  if(modals.has(aux(start)) || ['have','has','had'].includes(aux(start))) selector++;
  const verb=lookup(tokens[selector]);
  if(!verb.verbs.length) return old;
  let i=selector+1;
  const marked=['that','whether','if'].includes(key(i));
  const permitted=verb.frames.some(f=>f.tran?.some(v=>typeof v==='string' && v.startsWith('fincomp(')));
  if(!marked && (!permitted || prepositions.has(key(i)) || key(i)==='about')) return old;
  if(marked) i++;
  function nounEnd(at) {
    if(pronounSubject.has(key(at))) return at+1;
    const det=subjectsWithDeterminer.has(key(at));
    let j=at+Number(det);
    while(j-at<5 && lookup(tokens[j]).pos.has('ADJ') && !Object.hasOwn(auxiliary,key(j+1)) && lookup(tokens[j+1]).nouns.length) j++;
    if(lookup(tokens[j]).nouns.length && !Object.hasOwn(auxiliary,key(j))) return j+1;
    return Object.hasOwn(demonstratives,key(at))?at+1:at;
  }
  const end=nounEnd(i);
  if(end===i) return marked || key(i)==='◇'?unknown:old;
  i=end;
  if(key(i)==='and') {
    i=nounEnd(i+1);
  }
  if(key(i)==='◇') return unknown;
  while(lookup(tokens[i]).pos.has('ADV') && !lookup(tokens[i]).verbs.length) i++;
  const inner=aux(i);
  if(!Object.hasOwn(auxiliary,inner) && !modals.has(inner)) {
    if(!lookup(tokens[i]).verbs.some(finite)) return marked?unknown:old;
    i++;
  } else {
    i++;
    if(key(i)==='not') i++;
    if(prepositions.has(key(i))) {
      const end=nounEnd(i+1);
      if(end===i+1) return unknown;
      i=end;
    } else {
      const predicate=lookup(tokens[i]);
      if(!predicate.pos.has('ADJ') && !predicate.verbs.length && !predicate.pos.has('ADV') &&
          !['on','off'].includes(key(i))) return unknown;
      i++;
    }
  }
  // The complement is complete. Consider the immediately following matrix
  // predicate; a later complement or editable tail cannot redirect this span.
  if(Object.hasOwn(auxiliary,aux(i))) return {state:'located',token:tokens[i]};
  return unknown;
}

export function inspectGrammar(text, lookup, {forCompletion=false, scoped=false, strictRelative=false, guardedRelative=false, progressiveHead}={}) {
  const tokens=words(text);
  const issues=[];
  const support=[];
  const add=(id,from,to,focus,suggestions=[],severity='error')=>{
    const interpretation={
      'subject-fragment':'genre-dependent fragment',
      'infinitive-complement':'context-dependent attachment',
      'auxiliary-before-to-phrase':'possible but marked attachment',
      'participle-without-auxiliary':'possible reduced relative clause',
      'embedded-subject-agreement':'bounded subject-head analysis',
      'gerund-complement':'usual verb complement',
      'modal-perfect-participle':'usual perfect auxiliary chain'
    };
    issues.push({id,kind:'Grammar',engine:'Rêver',severity,
      ...(scoped && severity==='review'?{interpretation:interpretation[id]??'multiple compatible readings'}:{}),
      from:from.start,to:to.end,start:focus.start,end:focus.end,source:focus.surface,suggestions});
  };
  for(let i=0;i<tokens.length;i++) {
    const token=tokens[i], next=tokens[i+1], third=tokens[i+2];
    const key=token.key, nextKey=next?.key;
    if (determiners.has(key) && boundary(next) && token.surface!=='A') {
      add('missing-nominal',token,token,token);
    }
    if ((Object.hasOwn(demonstratives,key)||key==='a'||key==='an') && next && !next.surface.match(/^\p{Lu}/u)) {
      const nextReading=lookup(next);
      const nums=nounNumbers(nextReading.nouns);
      // After a demonstrative, an adjective can precede a later nominal head.
      // Ambiguous count nouns/verbs are left to the caller when a verbal clause is also viable.
      if(nums.size===1 && !nextReading.pos.has('ADJ') && !lookup(third).nouns.length &&
          (key!=='that'||!nextReading.verbs.some(isThird))) {
        const expected=demonstratives[key]??'singular';
        if(!nums.has(expected)) {
          const pair={this:'these',that:'those',these:'this',those:'that'};
          add('determiner-number',token,next,token,pair[key]?[pair[key]]:[]);
        }
      }
      if ((key==='a'||key==='an') && nextReading.phonetics.length && /^[a-z]+$/i.test(next.surface)) {
        const onsets=new Set(nextReading.phonetics.map(p=>vowelPhone.test((Array.isArray(p)?p[0]:p.split(' ')[0]))));
        if(onsets.size===1 && onsets.has(key==='a')) add('article-sound',token,next,token,[key==='a'?'an':'a']);
      }
    }
    if(prepositions.has(key) && Object.hasOwn(objectCase,nextKey) && (boundary(third) || !lookup(third).verbs.some(finite))) {
      add('preposition-case',token,next,next,[objectCase[nextKey]]);
    }
    const start=sentenceStart(tokens,i);
    if(start && pronounSubject.has(key) && next) {
      const reading=lookup(next);
      const following=tokens[i+2];
      if (following && boundary(tokens[i+3]) && reading.pos.has('ADV') && !reading.verbs.length &&
          lookup(following).pos.has('ADJ') && !lookup(following).verbs.some(isThird)) {
        add('missing-finite-verb',token,following,next);
      }
      if (Object.hasOwn(auxiliary,nextKey)) {
        const expected=expectedNumber(key,nextKey);
        if(expected!==nextKey && !(nextKey==='were' && ['i','he','she','it'].includes(key))) {
          add('subject-agreement',token,next,next,[expected]);
        }
      } else if (reading.verbs.some(knownVerb) && reading.verbs.every(knownVerb) &&
          !/^(?:you|we|they)$/u.test(nextKey) && following?.key!=='◇' &&
          !reading.verbs.some(v=>isThird(v)===singularSubject.has(key) &&
            (isBase(v)||isThird(v)) || v.morphology?.tense==='past') && !modals.has(nextKey)) {
        // Permit "we students", dialectal/subjunctive fragments, and unknown readings to remain reviewable.
        if(!reading.verbs.some(v=>v.morphology?.verbForm==='participle') || nextKey.endsWith('ing')) {
          add('finite-verb-form',token,next,next,[],reading.nouns.length && boundary(following)?'review':'error');
        }
      }
    }
    if(scoped && start && subjectsWithDeterminer.has(key) && next && third) {
      const numbers=nounNumbers(lookup(next).nouns);
      const plural=numbers.has('plural');
      // A bounded subject head followed by one PP or a finite relative clause.
      // Stop at punctuation, coordination, a gap, or another clause opener.
      let matrix;
      if(prepositions.has(third.key) && determiners.has(tokens[i+3]?.key) && lookup(tokens[i+4]).nouns.length)
        matrix=tokens[i+5];
      const relative=['who','that','which'].includes(third.key);
      if(relative && strictRelative) matrix=relativeMatrix(tokens,i+3,lookup);
      const route=relative && guardedRelative && !strictRelative ? complementMatrix(tokens,i+3,lookup) : {state:'legacy'};
      if(route.state==='located') matrix=route.token;
      if(relative && !strictRelative && route.state==='legacy') {
        let finiteSeen=false;
        for(const t of tokens.slice(i+3,i+16)) {
          if(!/^\p{L}/u.test(t.surface)||['and','or','if','who','which','that','while','because'].includes(t.key)) break;
          if(finiteSeen && /^(?:is|are|was|were|has|have|does|do)(?:n't)?$/.test(t.key)) {matrix=t;break;}
          if(lookup(t).verbs.some(v=>v.morphology?.verbForm==='finite') || /n't$/.test(t.key)) finiteSeen=true;
        }
      }
      if(numbers.size===1 && matrix) {
        const verb=matrix.key.replace(/n't$/,'');
        if(Object.hasOwn(auxiliary,verb) && verb!==expectedNumber(plural?'they':'it',verb))
          add('embedded-subject-agreement',next,matrix,matrix,[],'review');
      }
      // Reduced relatives can also begin with a participle. Keep this advisory.
      const forms=lookup(third).verbs;
      if(forms.length && forms.every(pastParticiple) && !lookup(third).pos.has('ADJ'))
        add('participle-without-auxiliary',next,third,third,[],'review');
    }
    if(scoped && modals.has(key) && nextKey==='have' && third) {
      const readings=lookup(third);
      if(readings.verbs.length && !readings.nouns.length && !readings.pos.has('ADJ') &&
         readings.verbs.every(knownVerb) && !readings.verbs.some(pastParticiple))
        add('modal-perfect-participle',token,third,third,[],'review');
    }
    if(scoped && /^(enjoy|enjoyed|enjoys|avoid|avoided|avoids)$/.test(key) && nextKey==='to' && lookup(third).verbs.some(isBase))
      add('gerund-complement',token,third,next,[],'review');
    const personalName=start && /^\p{Lu}[\p{Ll}]+$/u.test(token.surface) &&
      lookup(token).nouns.some(n=>n.posClass==='person' && n.surface===token.surface);
    if(personalName && next && hasSubject(text,token,next)) {
      const predicate=lookup(next);
      if(Object.hasOwn(auxiliary,nextKey)) {
        const expected=expectedNumber('it',nextKey);
        if(expected!==nextKey && nextKey!=='were') add('noun-subject-agreement',token,next,next,[expected]);
      } else if(predicate.verbs.some(isBase) && predicate.verbs.every(v=>!isThird(v) && v.morphology?.tense!=='past') &&
          next.surface===nextKey && !modals.has(nextKey) && (third && !boundary(third) || !predicate.nouns.length)) {
        add('noun-subject-agreement',token,next,next);
      }
    }
    if(start && subjectsWithDeterminer.has(key) && next && third &&
        hasSubject(text,token,next) && hasSubject(text,next,third)) {
      const head=lookup(next), predicate=lookup(third);
      const numbers=nounNumbers(head.nouns);
      if(numbers.size===1 && !head.pos.has('ADJ') && (!predicate.nouns.length ||
            (!lookup(tokens[i+3]).pos.has('NOUN') && !lookup(tokens[i+3]).verbs.some(finite)))) {
        const plural=numbers.has('plural');
        if(Object.hasOwn(auxiliary,third.key)) {
          const expected=expectedNumber(plural?'they':'it',third.key);
          if(expected!==third.key && third.key!=='were') add('noun-subject-agreement',token,third,third,[expected]);
        } else if(predicate.verbs.some(presentForm) && predicate.verbs.every(knownVerb) &&
            !predicate.verbs.some(v=>v.morphology?.tense==='past'||(presentForm(v)&&isThird(v)!==plural))) {
          add('noun-subject-agreement',token,third,third);
        }
      } else if(progressiveHead && /^(?:is|are)$/.test(third.key) && next.surface===next.key &&
          !head.pos.has('ADJ') && hasSubject(text,third,tokens[i+3]) &&
          lookup(tokens[i+3]).verbs.some(r=>r.rawPos==='vg'||r.inflectionAlternative===16)) {
        // A following present participle supports an auxiliary reading even
        // when "are" has a noun sense. Keep common nouns distinct from names.
        const nouns=head.nouns.filter(r=>r.surface===next.surface);
        const attested=nounNumbers(nouns);
        if(attested.size===1 && progressiveHead(nouns)) {
          const expected=attested.has('plural')?'are':'is';
          if(expected!==third.key) add('noun-subject-agreement',token,third,third,[expected],'review');
        }
      }
    }
    if(['have','has','had'].includes(key) && pronounSubject.has(tokens[i-1]?.key) && next) {
      const reading=lookup(next);
      if(reading.verbs.length && reading.verbs.every(knownVerb) && !reading.nouns.length &&
          (!reading.pos.has('ADJ') || boundary(third)) && !reading.verbs.some(pastParticiple)) {
        add('perfect-participle',token,next,next);
      }
    }
    if(Object.hasOwn(objectCase,nextKey) && pronounSubject.has(tokens[i-1]?.key) && determiners.has(third?.key) &&
        lookup(token).frames.some(frame=>frame.ditran?.some(pattern=>/^np,np/u.test(pattern)))) {
      add('indirect-object-case',token,third,next,[objectCase[nextKey]]);
    }
    if(modals.has(key) && (pronounSubject.has(tokens[i-1]?.key) || (start && key!=='can' && key!=='will'))) {
      const complement=nextKey==='not'?third:next;
      if(complement && !boundary(complement)) {
        const reading=lookup(complement);
        if(reading.verbs.some(knownVerb) && !reading.verbs.some(isBase)) {
          add('modal-base-form',token,complement,complement,[],key==='can' && reading.nouns.length?'review':'error');
        }
      }
    }
    if(nextKey==='to' && third && !boundary(third)) {
      const obj=lookup(third);
      const np=determiners.has(third.key) || Object.hasOwn(demonstratives,third.key) ||
        /^(?:me|him|her|us|them|you|it)$/u.test(third.key) || obj.pos.has('PROPN');
      if(np && !obj.verbs.some(isBase)) {
        const verb=lookup(token);
        const hasFrame=verb.frames.some(entry=>Object.values(entry).some(values=>Array.isArray(values) &&
          values.some(frame=>typeof frame==='string' && /pphr\(to,np\)/.test(frame))));
        if(hasFrame) support.push({id:'attested-to-noun-phrase',from:token.start,to:third.end});
        else if(verb.frames.length && verb.verbs.some(v=>selectsInfinitive.has(v.lemma))) {
          add('infinitive-complement',token,third,token,[],scoped?'review':'error');
        } else if (forCompletion && (Object.hasOwn(auxiliary,key) || modals.has(key))) {
          // "was to the left" can be grammatical. Penalize uncertain destination fits without blocking them.
          add('auxiliary-before-to-phrase',token,third,token,[],'review');
        }
      }
    }
    if (forCompletion && start && ['am','is','are','was','were'].includes(key) && next &&
        !lexicallyNoun(lookup(next)) && !text.slice(token.start).split(/[.!;\n]/u)[0].includes('?') &&
        !/^\s*[,\)]/u.test(text.slice(next.end))) {
      add('subject-fragment',token,next,token,[],'review');
    }
  }
  return {issues,support};
}
