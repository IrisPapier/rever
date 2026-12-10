// SPDX-License-Identifier: AGPL-3.0-only
const esdbTags=new Set('? a0 a1 a2 abbr aj0 aj1 aj2 av0 av1 av2 c d d1 d2 ds i m0 ms n0 np ns nsp pn0 pn1 pnd pnp pnr0 pnrs pns pp pre s suf v0 vd vds vg vn vs vs2 vs3 vss we wep wp x'.split(' '));
const roles={obj:'object',subj:'subject',poss:'possessive-determiner',possnom:'possessive-pronoun',refl:'reflexive',univ:'universal',dem:'demonstrative','indef(neg)':'negative-indefinite','indef(assert)':'assertive-indefinite','indef(nonassert)':'nonassertive-indefinite'};
const variants={fst_sing:[1,'singular'],fst_plur:[1,'plural'],second:[2,null],sec_sing:[2,'singular'],sec_plur:[2,'plural'],third:[3,null],thr_sing:[3,'singular'],thr_plur:[3,'plural']};
// British Council, Possessives: pronouns (personal determiners and independent forms).
const personalReferents=new Set('i me you he him she her it we us they them'.split(' '));
const personalPossessives=new Set('my mine your yours his her hers its our ours their theirs'.split(' '));
export function morphologyReadings(observation, versions, records) {
  const {source,eui,wordId}=observation;
  const base={source,version:versions[source],recordId:eui??wordId,observation};
  // ESDB's closed source tag inventory is pinned with the dictionary build.
  if (source==='esdb' && !esdbTags.has(observation.rawPos)) {
    return [{...base,features:{},status:'unrecognized',unknown:[observation.rawPos]}];
  }
  const fields=source==='specialist' && observation.categoryBits===512 && records[eui];
  if (source==='specialist' && observation.categoryBits===4 && observation.inflectionBits===262144) {
    const agreement=[[1,'plural'],[2,'singular'],[2,'plural'],[3,'plural']];
    return [{...base,features:{permittedAgreement:agreement.map(([person,number])=>({person,number})),actualSubject:null},status:'source-attested'}];
  }
  if (source==='specialist' && (observation.categoryBits>2047 || observation.inflectionBits>16777215)) {
    return [{...base,features:{},status:'unrecognized',unknown:[observation.categoryBits,observation.inflectionBits]}];
  }
  if (!fields) return [{...base,features:{},status:source==='specialist' && observation.categoryBits===512?'missing-linked-record':'raw-evidence'}];
  const types=fields.type??[];
  const values=fields.variants??[];
  const raw=structuredClone(fields);
  const functions=types.filter(t=>['obj','subj','poss','possnom'].includes(t));
  const attributes=types.filter(t=>!functions.includes(t) && Object.hasOwn(roles,t)).map(t=>roles[t]);
  if (types.length>1 && values.length>1)
    return [{...base,fields:raw,features:{},status:'unresolved-pairing',attributes}];
  const unknown=[...types.filter(t=>!Object.hasOwn(roles,t)),...values.filter(v=>!Object.hasOwn(variants,v))];
  return (functions.length?functions:[null]).flatMap(type=>(values.length?values:[null]).map(variant=>{
    const role=roles[type]??null;
    const [person,number]=Object.hasOwn(variants,variant)?variants[variant]:[null,null];
    const agreement={person,number};
    const features={};
    if(type==='poss'||type==='possnom'){
      // The personal possessive paradigm licenses owner agreement. Interrogative
      // possessives leave the identity of the owner open.
      features.possessor=personalPossessives.has(fields.base?.[0])&&!fields.interrogative?{person,number}:{person:null,number:null};
    } else if(type && personalReferents.has(fields.base?.[0]?.toLowerCase())) features.referent={person,number};
    return {...base,fields:raw,type,variant,role,attributes,sourceAgreement:agreement,features,
      status:unknown.length?'unrecognized':!role||!number||fields.interrogative?'underspecified':'source-attested',unknown};
  }));
}
