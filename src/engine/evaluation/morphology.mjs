// SPDX-License-Identifier: AGPL-3.0-only
// ESDB field meanings: en-wl/wordlist, pinned f7f278c, libscowl/constdata.sql.
const featuresByCode = {
  ns:{Number:'Plur'}, nss:{Number:'Plur'}, nsp:{Number:'Plur'}, nssp:{Number:'Plur'},
  ds:{Number:'Plur'}, pns:{Number:'Plur'}, pnr0:{Number:'Sing'}, pnrs:{Number:'Plur'},
  vd:{Tense:'Past',VerbForm:'Fin'}, vds:{Tense:'Past',VerbForm:'Fin',Number:'Plur'},
  vn:{Tense:'Past',VerbForm:'Part'}, vg:{Tense:'Pres',VerbForm:'Part'},
  vs:{Tense:'Pres',VerbForm:'Fin',Person:'3',Number:'Sing'},
  vs3:{Tense:'Pres',VerbForm:'Fin',Person:'3',Number:'Sing'},
  vs2:{Tense:'Pres',VerbForm:'Fin',Person:'2',Number:'Sing'},
  vss:{Tense:'Pres',VerbForm:'Fin',Number:'Plur'},
  a1:{Degree:'Cmp'},aj1:{Degree:'Cmp'},av1:{Degree:'Cmp'},d1:{Degree:'Cmp'},
  a2:{Degree:'Sup'},aj2:{Degree:'Sup'},av2:{Degree:'Sup'},d2:{Degree:'Sup'}
};

export function morphologyTokens(text) {
  // Preserve alphanumeric compounds, combining marks and original UTF-16 offsets.
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’‐‑-][\p{L}\p{M}\p{N}]+)*/gu)]
    .filter(m=>/\p{L}/u.test(m[0]))
    .map(m=>({surface:m[0], key:m[0].normalize('NFC').toLowerCase(),start:m.index,end:m.index+m[0].length}));
}

// NIH LVG inflection bitmask table. Multi-bit observations encode alternatives.
const finite = (Tense, extra = {}) => ({VerbForm:'Fin', Tense, ...extra});
const specialistFeatures = {
  NOUN: {8:{Number:'Plur'},512:{Number:'Sing'}},
  ADJ: {2:{Degree:'Cmp'},4:{Degree:'Sup'},256:{Degree:'Pos'}},
  VERB: {
    16:{VerbForm:'Part',Tense:'Pres'},32:finite('Past'),64:{VerbForm:'Part',Tense:'Past'},
    128:finite('Pres',{Person:'3',Number:'Sing'}),1024:{VerbForm:'Inf'},
    262144:finite('Pres')
  }
};
specialistFeatures.ADV = specialistFeatures.ADJ;
specialistFeatures.AUX = {
  ...specialistFeatures.VERB,
  2048:finite('Pres'),4096:finite('Past'),8192:finite('Pres'),
  16384:finite('Pres',{Person:'1',Number:'Sing'}),
  32768:finite('Past'),65536:finite('Past'),131072:finite('Past',{Number:'Sing'}),
  524288:finite('Pres'),1048576:finite('Past',{Number:'Sing'}),
  2097152:finite('Pres'),4194304:finite('Pres',{Person:'3',Number:'Sing'}),8388608:finite('Pres')
};

export function readingsFromAnalyses(analyses) {
  return analyses.flatMap((analysis,index)=>(analysis.pos??[]).flatMap(pos=>{
    const reading = {analysisIndex:index, source:analysis.source, lemma:analysis.lemma??null, pos};
    if (analysis.source === 'specialist') {
      const bits = analysis.inflectionBits;
      const matches = Number.isInteger(bits) && bits > 0 && bits < 16777215
        ? Object.entries(specialistFeatures[pos] ?? {}).filter(([bit]) => (bits & Number(bit)) !== 0)
        : [];
      return matches.length ? matches.map(([bit,features])=>({...reading,inflectionBit:Number(bit),features:{...features}}))
        : [{...reading,features:{}}];
    }
    const code = analysis.rawPos === 'ms' ? (pos === 'NOUN' ? 'ns' : 'vs') : analysis.rawPos;
    return [{...reading, features:analysis.source==='esdb' ? {...featuresByCode[code]} : {}}];
  }));
}
