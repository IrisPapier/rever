// SPDX-License-Identifier: AGPL-3.0-only
// Traverse a small English grammar from both boundaries. Every pending letter
// must match, even when the partner crosses a token boundary. The grammar
// proposes readings. Only the independent document verifier can admit one.
import {grammarLexicon} from '../src/product/grammar.mjs';
const rev=s=>[...s].reverse().join('');
const closed=s=>s===rev(s);
const small={
  D:'a an the my our your his her their each every this that no one',
  M:'the some any these my our your all their no many more two',
  P:'in on at by with for of from to as into over after before under near',
  I:'i we you they', H:'he she it', O:'me him her you us it them',
  B:'is was', R:'are were', A:'may will can must should could did would',
  J:'and or but', W:'why how when where', E:'now again here there never ever always still just once'
};
const forms=[
  'F? L','F? N','N? N','N? L','L? N','L? F','F? I Y','F? I V O','N? I V D N','L V','N T','N Y','L Y','I V','I Y','H T','H Y','V O','V L','V D N','V M L','V P N','V P D N','V P M L','V P L',
  'L V N','L V L','L V D N','N T N','N T L','N T D N','N Y D N','L Y N','N Y L','I V N','I V L','I Y N','I Y D N','H T N',
  'D N T','D N Y','M L V','D N B F','M L R F','L R F','N B F','N B D N','L V P N','N T P N','N Y P N',
  'L A V','N A V','I A V','I V P N','H T P N','L E V','N E T','I E V','E V N','V F L','V D F N','V M F L',
  'A I V N?','A I V L?','A D N V?','A L V?','B D N F?','B H D N?','W A I V?','W A I V N?',
  'N? I V','N? I Y','F? I V','F? V N','L? V O','V N, V N','V L, V L','V P N, V M N','V N J V N','V N P N',
  'N? V D N','N? I V O','L? I V O','L V, L V','N T, N T','I V, I V','I Y D N J D N','I Y D N P D N'
].map(spec=>({spec,slots:spec.replace(/[,?]/g,'').split(' ')}));
// Optional title, contrast, address and conditional readings. Search these
// separately so their extra branches never steal the original clause quota.
const extended=[
  'F N','F L','N P N','N P D N','N P L','L P N','L P D N','F N P N','F N P D N',
  'N J N','L J L','F J F','N Q N','N Q D N','N Q L','F Q F','N J D N','N P F N',
  'V N','V L E','V N E','V F N','V D N E','V O D N','V O P N','V O P D N',
  'E V','E V L','E V D N','E V P N','I V F N','I V D N','I V D F N',
  'N, I V O','N, I V','N, V O','N, V D N','N, V P N','N, V L','N, V N',
  'N S I V','N S I Y','N S L V','L S I V','L S I Y','D N S I V',
  'N B E F','N B P N','N B P D N','L R P N','I A V D N','I A V L','I A V P N',
  'V N, E V N','V D N, V L','V D N J V','V D N J V N','V P N, V D N',
  'W V N?','W B D N?','W A H V?','W A I V D N?','A I V D N?','A I V O?'
].map(spec=>({spec,slots:spec.replace(/[,?]/g,'').split(' ')}));
// Relative clauses and questions can surround a word that never occurs
// at either edge. The two boundaries need not break at the same letter.
const embedded=[
 'B H D N I Y?','B H N I Y?','B H F N I Y?','B H D F N I Y?',
 'B H D N H Y?','B H N H Y?','B H L I Y?','B H F L I Y?',
 'B H D N I V?','B H N I V?','B H N?','B H F?','B H F N?',
 'R L I Y?','R M L I Y?','W B D N I Y?','W B N I Y?','W R M L I Y?',
 'N I Y','L I Y','N I V','L I V','D N I Y','D N I V','F N I Y',
 'I Y N','I Y F N','I Y L','I Y F L','I Y N P N','I Y N P D N',
 'I Y D F N','I Y D N P N','I Y D N P L','I Y D N P F N',
 'I Y N J N','I Y F N J N','D N Y N','D N T N','N Y N','N Y L',
 'N T O','N Y O','N T F','N Y F','L V O','L Y O','L V F','L Y F',
 'E F J F','E V D F N','E V F N','E V D N P N','E V N P N',
 'I A V N','I A V D N','A I V P N?','A I V F N?','A I V D F N?',
 'F N, F N','F L, F L','N, V D F N','I V N, I V L','N, I Y O','N, I Y D N',
 'N, I Y','L, I Y','N, I V D N','L, I V D N','N? I Y D N','L? I Y D N'
].map(spec=>({spec,slots:spec.replace(/[,?]/g,'').split(' ')}));
const paired=[
  'D N, D N','M L, M L','D F N, D N','D N, D F N','D N J D N',
  'D N P D N','M L P M L','F N J F N','N J N','F L','F N','N F',
  'U L V N?','U L V L?','U L V D N?','U H V N?','U I V N?',
  'U L V P N?','U M L V?','U M L V N?','U D N V D N?',
  'N, V D N','V N J V N','V P N, V D N','V P N, V M N','N Y D N',
  'N T D N','N T N','L V N','N A V','V P D N','V P M L','V D N',
  'V N, V L','V F L','E F J F','V D N, V D N','P N, P N'
].map(spec=>({spec,slots:spec.replace(/[,?]/g,'').split(' ')}));
const capFirst=w=>w[0].toUpperCase()+w.slice(1);
function realize(spec,words){
  const shape=spec.split(' ');
  return words.map((w,i)=>(!i||shape[i-1].endsWith('?')||w==='i'?capFirst(w):w)+shape[i].slice(1)).join(' ');
}
export function clauseSearch(lexicon){
  const lookup=grammarLexicon(lexicon),cache=new Map(),weight=new Map();
  const all=[];
  for(const w of lexicon.candidateKeys()){
    if(!/^[a-z]{3,15}$/.test(w))continue;
    const f=lexicon.frequency(w)??0;
    if(f<3.25||lexicon.searchRecord(w)?.surface!==w)continue;
    weight.set(w,Math.min(f,5.4));all.push(w);
  }
  all.sort((a,b)=>weight.get(b)-weight.get(a));
  const fixed=Object.fromEntries(Object.entries(small).map(([k,v])=>[k,v.split(' ')]));
  fixed.U=['do','does','did','can','will','would','could','should','must','may'];
  fixed.Q=['not','without','versus','against'];
  fixed.S=['that','when','as','if','while','until'];
  function matches(w,tag){
    if(fixed[tag])return fixed[tag].includes(w);
    if(!cache.has(w)){
      const r=lookup({key:w,surface:w}),pos=new Set();
      if(r.pos.has('NOUN')){
        if(r.nouns.some(n=>n.morphology?.number==='plural'))pos.add('L');
        if(!pos.has('L')||r.nouns.some(n=>n.morphology?.number==='singular'))pos.add('N');
      }
      if(r.pos.has('ADJ'))pos.add('F');
      for(const v of r.verbs){
        const m=v.morphology;
        if(['base','infinitive'].includes(m?.verbForm))pos.add('V');
        if(m?.tense==='present'&&m.person==='third')pos.add('T');
        if(m?.tense==='past'&&m.verbForm==='finite')pos.add('Y');
      }
      cache.set(w,pos);
    }
    return cache.get(w).has(tag);
  }
  // Index the final unresolved slot by its exact mirror overhang. Also
  // keep two-letter buckets for steps that leave more than one slot.
  function direction(reverse){
    const buckets=new Map(),finish=new Map();
    const put=(map,key,w)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(w)};
    for(const w of all){
      const t=reverse?rev(w):w;
      for(let k=1;k<=2;k++)put(buckets,t.slice(0,k),w);
      for(let k=0;k<t.length;k++)if(closed(t.slice(k)))put(finish,t.slice(0,k),w);
    }
    return {buckets,finish};
  }
  const dirs=[direction(false),direction(true)];
  return function search(anchor,{budget=140000,offset=0,limit=72,more=false,required=[]}={}){
    const hits=new Map(),xs=[];
    let visits=0;
    if(more==='bound'){
      // Bind whole required words to distinct slots BEFORE enumerating the
      // remaining dictionary. Never truncate an anchor or skip the final proof.
      const needed=[...new Set([anchor,...required.map(w=>w.toLowerCase())])];
      if(needed.length<=5&&needed.every(w=>/^[a-z]{1,20}$/.test(w))){
        const templates=needed.length===1?paired:[...paired,...forms,...embedded,...extended];
        for(const {spec,slots} of templates){
          if(slots.length<needed.length)continue;
          const locked=Array(slots.length);
          function bind(k){
            if(xs.length>=1024)return;
            if(k===needed.length){xs.push({spec,slots,locks:locked.slice()});return}
            const word=needed[k];
            for(let j=0;j<slots.length;j++){
              if(locked[j]||!matches(word,slots[j]))continue;
              locked[j]=word;bind(k+1);locked[j]=undefined;
            }
          }
          bind(0);
        }
      }
    }else for(const {spec,slots} of more==='nested'?embedded:more?extended:forms)for(let i=0;i<slots.length;i++){
      if(!fixed[slots[i]]&&matches(anchor,slots[i]))xs.push({spec,slots,i});
    }
    for(const {spec,slots,i,locks} of xs){
      const parts=Array(slots.length),start=visits;
      const quota=Math.ceil(budget/Math.max(1,xs.length));
      function walk(a,b,rest,fromRight){
        if(a>b){
          if(!closed(rest)||new Set(parts).size<parts.length-1)return;
          const key=parts.join(' ');
          if(hits.has(key)||/\b(?:a [aeiou]|an [^aeiou])/.test(key))return;
          if(!closed(parts.join('')))throw Error('invalid mirror traversal');
          const content=parts.filter((_,j)=>!fixed[slots[j]]);
          if(new Set(content).size!==content.length)return;
          const merit=content.reduce((v,w)=>v+(weight.get(w)??3),0)/content.length+
            (spec.includes(',')?-.9:0)+(spec.includes('?')?.24:0)+Number(parts.length>=3&&parts.length<=5)*.28;
          hits.set(key,{value:realize(spec,parts),pattern:spec,merit});return;
        }
        const size=j=>j===i||locks?.[j]?1:fixed[slots[j]]?.length??all.length;
        const right=rest?fromRight:size(b)<size(a);
        const j=right?b:a,tag=slots[j],dir=dirs[+right];
        let choices=locks?.[j]?[locks[j]]:j===i?[anchor]:fixed[tag];
        if(!choices&&a===b){
          choices=[...(dir.finish.get(rest)??[])];
          for(let k=3;k<=rest.length;k++){
            if(!closed(rest.slice(k)))continue;
            const t=rest.slice(0,k),w=right?rev(t):t;
            if(weight.has(w))choices.push(w);
          }
        }
        if(!choices)choices=rest?(dir.buckets.get(rest.slice(0,2))??[]):all;
        const advance=choices.length>100?offset*53:0;
        for(let k=0;k<choices.length;k++){
          if(visits>=budget||visits-start>=quota)return;
          visits++;
          const w=choices[(k+advance)%choices.length],t=right?rev(w):w;
          if(!(t.startsWith(rest)||rest.startsWith(t))||!matches(w,tag))continue;
          parts[j]=w;
          walk(a+Number(!right),b-Number(right),t.length>rest.length?t.slice(rest.length):rest.slice(t.length),t.length>rest.length?!right:right);
        }
      }
      walk(0,slots.length-1,'',false);
    }
    const counts=new Map();
    const rows=[...hits.values()].sort((a,b)=>b.merit-a.merit);
    for(const r of rows){r.index=counts.get(r.pattern)??0;counts.set(r.pattern,r.index+1)}
    rows.sort((a,b)=>a.index-b.index||b.merit-a.merit);
    if(!more&&['nested','directed','voice','images'].includes(process.env.LI_READING)){
      // Only extend readings grounded in a finite clause, a question or a
      // determiner. Reserve the old pool for short phrases and imperatives.
      const nested=search(anchor,{more:'nested',budget:125000,limit:160,offset});
      const seen=new Set(rows.map(r=>r.value.toLowerCase().replace(/[,?]/g,'')));
      const extra=nested.rows.filter(r=>!seen.has(r.value.toLowerCase().replace(/[,?]/g,''))&&
        !r.pattern.includes(',')&&(/\?$/.test(r.pattern)||/\b[VDTBY]\b/.test(r.pattern)));
      extra.sort((a,b)=>Number(b.pattern.endsWith('?'))-Number(a.pattern.endsWith('?'))||b.merit-a.merit);
      const bound=['directed','images'].includes(process.env.LI_READING)?search(anchor,{more:'bound',required,budget:85000,limit:48,offset}):null;
      const locked=bound?.rows.filter(r=>!seen.has(r.value.toLowerCase().replace(/[,?]/g,''))&&
        (required.length>1||r.pattern.endsWith('?')||r.pattern.includes(',')||r.pattern==='F L'||r.pattern==='E F J F'))??[];
      const chosen=[...locked.slice(0,6),...extra.slice(0,10)];
      if(bound)for(const entry of bound.rows){
        if(!['F L','E F J F','D N, D N','M L, M L'].includes(entry.pattern))continue;
        // A two-word title may already have been proposed as a question.
        const idx=rows.findIndex(r=>r.value.toLowerCase().replace(/[,?]/g,'')===entry.value.toLowerCase());
        if(idx>=0)rows.splice(idx,1);
        if(!chosen.includes(entry))chosen.unshift(entry);
      }
      const list=rows.slice();
      list.splice(3,0,...chosen);
      return {rows:list.slice(0,limit),visits:visits+nested.visits+(bound?.visits??0),found:hits.size+extra.length,extra:extra.length,bound:bound?{offered:locked.length,assignments:bound.forms,visits:bound.visits}:undefined,forms:xs.length+nested.forms,vocabulary:all.length};
    }
    if(!more&&process.env.LI_READING==='literary'){
      const second=search(anchor,{more:true,budget:95000,limit,offset});
      const seen=new Set(rows.map(r=>r.value.toLowerCase().replace(/[,?]/g,'')));
      const extra=second.rows.filter(r=>!seen.has(r.value.toLowerCase().replace(/[,?]/g,'')));
      const mixed=rows.flatMap((r,i)=>extra[i]?[r,extra[i]]:[r]).concat(extra.slice(rows.length));
      return {rows:mixed.slice(0,limit),visits:visits+second.visits,found:hits.size+extra.length,extra:extra.length,forms:xs.length+second.forms,vocabulary:all.length};
    }
    return {rows:rows.slice(0,limit),visits,found:hits.size,forms:xs.length,vocabulary:all.length};
  };
}
