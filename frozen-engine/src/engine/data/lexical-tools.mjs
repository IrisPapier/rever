// SPDX-License-Identifier: AGPL-3.0-only
// v0.3 additive tools. Raw lexical identity, normalized lookup, and palindrome
// matching keys are intentionally distinct. No automatic accent folding.
export function normalizedLookup(s){
  if(typeof s!=="string")throw TypeError("Expected a string");
  return s.normalize("NFC").trim().replace(/[‘’ʼ]/gu,"'").replace(/[‐‑‒–—]/gu,"-").replace(/\s+/gu," ").toLowerCase();
}
export function accentAlias(s){return normalizedLookup(s).normalize("NFD").replace(/\p{M}/gu,"").normalize("NFC");}
const latinName=/^[\p{Script=Latin}\p{M}]+(?:[ '\-][\p{Script=Latin}\p{M}]+)*$/u;
export function validName(s){const k=normalizedLookup(s);return k.length>0&&k.length<=100&&latinName.test(k)&&/\p{L}/u.test(k)&&!/^\p{M}/u.test(k);}
const VOWELS=new Set("AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW".split(" "));
const CONSONANTS=new Set("B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH".split(" "));
export function parsePronunciation(s){
  if(typeof s!=="string")throw TypeError("Expected ARPABET string");
  const parts=s.trim().toUpperCase().split(/\s+/);
  if(!parts.length||parts.some(x=>!CONSONANTS.has(x)&&!(VOWELS.has(x.slice(0,-1))&&/[012]$/.test(x))))throw Error("Invalid ARPABET pronunciation");
  const stress=parts.filter(x=>/[012]$/.test(x)).map(x=>x.at(-1)).join("");
  let ix=parts.findLastIndex(x=>/[12]$/.test(x));
  if(ix<0)ix=parts.findLastIndex(x=>/0$/.test(x));
  const bare=parts.map(x=>x.replace(/[012]$/,""));
  const vIndex=parts.findIndex(x=>/[012]$/.test(x));
  return {phonemes:parts.join(" "),syllables:stress.length||null,stress:stress||null,rhyme:ix<0?null:bare.slice(ix).join(" "),onset:vIndex<0?null:bare.slice(0,vIndex).join(" "),firstVowel:vIndex<0?null:bare[vIndex],lastConsonant:CONSONANTS.has(bare.at(-1))?bare.at(-1):null};
}
export function createNameLexicon(initial=[]){
  const entries=new Map();
  function add(input){
    const r=typeof input==="string"?{name:input}:input;
    if(!r||typeof r.name!=="string"||!validName(r.name))throw Error("Invalid name: "+String(r?.name));
    const name=r.name.normalize("NFC").trim().replace(/\s+/gu," ");
    const key=normalizedLookup(name);
    if(r.pronunciations!==undefined&&(!Array.isArray(r.pronunciations)||r.pronunciations.length>20))throw Error("Expected pronunciation array");
    const pronunciations=[...new Set((r.pronunciations??[]).map(x=>parsePronunciation(x).phonemes))];
    const previous=entries.get(key);
    entries.set(key,{name:previous?.name??name,pronunciations:[...new Set([...(previous?.pronunciations??[]),...pronunciations])],source:"user",status:"user-declared"});
    return entries.get(key);
  }
  // Atomic import: validate in a temporary lexicon before altering existing data.
  function importText(text){
    if(typeof text!=="string"||text.length>2000000)throw Error("Name list too large");
    const t=text.trim();if(!t)return 0;
    let rows;
    if(t.startsWith("{")){const o=JSON.parse(t);if(o.version!==1||!Array.isArray(o.names))throw Error("Unsupported name lexicon format");rows=o.names;}
    else rows=t.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(rows.length>20000)throw Error("Too many names");
    const checked=createNameLexicon(rows);
    for(const r of checked.entries())add(r);
    return checked.size();
  }
  for(const r of initial)add(r);
  return Object.freeze({add,remove:s=>entries.delete(normalizedLookup(s)),get:s=>entries.get(normalizedLookup(s))??null,entries:()=>[...entries.values()].map(x=>({...x,pronunciations:[...x.pronunciations]})),size:()=>entries.size,importText,exportText:()=>JSON.stringify({version:1,names:[...entries.values()].map(({name,pronunciations})=>({name,pronunciations}))},null,2)});
}
const QUARANTINE="legacy-extension-uncorroborated";
export function createLexicalTools({base,quality={},names={},ipa={},inferred={},userNames=createNameLexicon()}){
  let aliases,accentIndex;
  function ensureAliases(){
    if(aliases)return;
    aliases=new Map();
    for(const k of base.candidateKeys()){const n=normalizedLookup(k);if(!aliases.has(n))aliases.set(n,[]);aliases.get(n).push(k);}
  }
  function nameEvidence(s){const k=normalizedLookup(s),u=userNames.get(s);const official=(Object.hasOwn(names,k)?names[k]:[]).map(([surface,source,type])=>({surface,source,type,status:"source-attested"}));return [...official,...(u?[{surface:u.name,source:"user",type:"custom",status:"user-declared"}]:[])];}
  function direct(s){ensureAliases();return aliases.get(normalizedLookup(s))??[];}
  function eligible(k,profile){return profile==="extended"||quality[k]!==QUARANTINE;}
  const api={
    userNames,
    lookup(s,{accentFallback=false,profile="default",includeNames=false}={}){
      const query=normalizedLookup(s);let keys=direct(s);let match=keys.includes(s.toLowerCase())?"exact":"normalized";
      let n=nameEvidence(s);
      if(!keys.length&&n.some(r=>r.surface.toLowerCase()===s.toLowerCase()))match="exact";
      if(!keys.length&&!n.length&&accentFallback){
        if(!accentIndex){accentIndex=new Map();for(const k of aliases.keys()){const folded=accentAlias(k);if(!accentIndex.has(folded))accentIndex.set(folded,[]);accentIndex.get(folded).push(k);}for(const k of Object.keys(names)){const f=accentAlias(k);if(!accentIndex.has(f))accentIndex.set(f,[]);if(!accentIndex.get(f).includes(k))accentIndex.get(f).push(k);}}
        const matches=accentIndex.get(accentAlias(s))??[];
        keys=[...new Set(matches.flatMap(k=>aliases.get(k)??[]))];
        n=matches.flatMap(k=>nameEvidence(k));match="accent-alias";
      }
      const records=keys.filter(k=>eligible(k,profile)).map(k=>({...base.searchRecord(k),quality:quality[k]??"standard"}));
      return {query,match:records.length||n.length?match:"none",records,names:includeNames?n:[],nameRecognized:n.length>0,
        userDeclared:!!userNames.get(s),admitted:records.length>0||(includeNames&&n.length>0),
        quarantined:keys.filter(k=>!eligible(k,profile)),
        // Never turn name frequency into a negative lexical quality penalty.
        nameFrequencyPolicy:n.length?"neutral-when-name-reading-selected":null};
    },
    *candidateKeys({profile="default",includeNames=false}={}){
      ensureAliases();const seen=new Set();
      for(const [k,raw] of aliases)if(raw.some(x=>eligible(x,profile))){seen.add(k);yield k;}
      if(includeNames)for(const k of [...Object.keys(names),...userNames.entries().map(r=>normalizedLookup(r.name))]){
        if(!k.includes(" ")&&!seen.has(k)){seen.add(k);yield k;}
      }
    },
    pronunciations(s,{allowInferred=false}={}){
      const k=normalizedLookup(s),raw=direct(s);
      const lookup=[...new Set([k,...raw])];
      const result=new Map();
      for(const x of lookup)for(const p of base.get(x)?.phonetics??[])result.set(p,{...parsePronunciation(p),source:"cmudict",status:"attested"});
      for(const p of userNames.get(s)?.pronunciations??[])if(!result.has(p))result.set(p,{...parsePronunciation(p),source:"user",status:"user-declared"});
      if(!result.size&&allowInferred)for(const x of lookup)for(const [p,lemma,rule] of inferred[x]??[])result.set(p,{...parsePronunciation(p),source:"morphology+cmudict",status:"inferred",lemma,rule});
      return {arpabet:[...result.values()],ipa:lookup.flatMap(x=>ipa[x]??[]).map(value=>({value,source:"wordnet",status:"attested"}))};
    },
    // Word-level categorical indexes; optional inferred pronunciations never
    // silently become source-attested. Rebuild after editing user names.
    createPhoneticIndex({profile="default",includeNames=false,allowInferred=false}={}){
      const indexes=Object.fromEntries(["rhyme","onset","syllables","stress","firstVowel","lastConsonant"].map(x=>[x,new Map()]));
      let known=0;
      for(const word of api.candidateKeys({profile,includeNames})){
        const rows=api.pronunciations(word,{allowInferred}).arpabet;if(rows.length)known++;
        for(const row of rows)for(const [field,index] of Object.entries(indexes)){
          const key=row[field];if(key===null||key==="")continue;
          if(!index.has(key))index.set(key,new Map());
          const byWord=index.get(key),prev=byWord.get(word);
          if(!prev||prev.status==="inferred"&&row.status!=="inferred")byWord.set(word,{word,status:row.status,source:row.source});
        }
      }
      return {known,find:(field,value)=>{if(!Object.hasOwn(indexes,field))throw Error("Unknown phonetic field");return [...(indexes[field].get(value)?.values()??[])].sort((a,b)=>a.word.localeCompare(b.word));}};
    }
  };
  return Object.freeze(api);
}
