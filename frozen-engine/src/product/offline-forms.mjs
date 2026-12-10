// SPDX-License-Identifier: AGPL-3.0-only
// A narrow set of upstream English rules tested for the local writing tools.
const defaultRules = ['HE_LIKE','HE_VERB_AGR','HE_NEED','SHE_LIVE','IT_VBZ','NON3PRS_VERB','BASE_FORM','CD_NN'];
export const nounAgreementRules=[...defaultRules,'SUBJECT_VERB_AGREEMENT','SUBJECT_VERB_AGREEMENT_PLURAL',
  'AGREEMENT_SENT_START_2','NNS_OF_SINGULAR_AGREEMENT','PCT_PLURAL_NOUN_SINGULAR_VERB_AGREEMENT',
  'PCT_SINGULAR_NOUN_PLURAL_VERB_AGREEMENT','SINGULAR_NOUN_ADV_AGREEMENT'];
const segmenter = new Intl.Segmenter('en',{granularity:'sentence'});

export function openFormChecker(port, local=null, rules=defaultRules) {
  if (local) return checkSegments(segment=>local(segment,rules),rules);
  if (!port) return null;
  if (!/^\d+$/u.test(port) || Number(port)<1 || Number(port)>65535)
    throw new Error('Invalid local LanguageTool port');
  const url = 'http://127.0.0.1:'+port+'/v2/check';
  return checkSegments(async segment=>{
    const body=new URLSearchParams({text:segment,language:'en-US',enabledOnly:'true',enabledRules:rules.join(',')});
    const response=await fetch(url,{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(3500)});
    if(!response.ok)throw Error('Local grammar service unavailable');
    return response.json();
  },rules);
}

function checkSegments(request,rules) {
  return async text=>{
    const issues=[];
    // An unfinished dependency can change when the gap is filled. Check its
    // prefix and other sentences, preserving UTF-16 offsets used by the editor.
    const ranges = text.includes('◇') ? [...segmenter.segment(text)].map(({index,segment})=>({
      index,segment:segment.split('◇',1)[0]})) : [{index:0,segment:text}];
    try {
      for (const {index,segment} of ranges) {
        if (!segment.trim()) continue;
        const data = await request(segment);
        if (data.software?.version!=='6.6' || !Array.isArray(data.matches))
          throw Error('Unexpected local grammar engine');
        for (const match of data.matches) {
          if (!rules.includes(match.rule.id)) continue;
          const start=match.offset, end=start+match.length;
          if (!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>segment.length||end<=start) continue;
          const source=segment.slice(start,end);
          const alternatives=match.replacements.map(v=>v.value);
          // Surface a word-level edit only. Keep every original alternative in
          // evidence, including rephrasings which change the interpretation.
          const suggestions=alternatives.filter(v=>/^\p{L}+(?:['’]\p{L}+)?$/u.test(v));
          if(!/^\p{L}+$/u.test(source) || !suggestions.length) continue;
          issues.push({id:'offline-form-'+match.rule.id,kind:'Grammar',severity:'review',engine:'LanguageTool',
            message:match.message,start:index+start,end:index+end,source,suggestions,
            evidence:{rule:match.rule.id,version:data.software.version,alternatives,scope:[index,index+segment.length]}});
        }
      }
      return {status:'available',issues};
    } catch {return {status:'error',issues:[]};}
  };
}
