// SPDX-License-Identifier: AGPL-3.0-only
// RÊVER v0.2: each source stays separately licensed and lazily loaded.
// Inject read(path): Promise<Uint8Array>; file:// deployments must supply bytes
// from the build bundle/explicit local file access rather than depending on fetch.
import {morphologyReadings} from './morphology-readings.mjs';
const sources={
  core:"core/candidates.json.gz",
  esdb:"esdb/lexicon.json.gz", specialist:"specialist/morphology.json.gz",
  syntax:"specialist/syntax.json.gz", wordnet:"wordnet/entries.json.gz",
  synsets:"wordnet/synsets.json.gz", cmudict:"cmudict/pronunciations.json.gz",
  wordfreq:"wordfreq/large_en.msgpack.gz"
};
const dec=new TextDecoder("utf-8",{fatal:true});
export const lookupKey=s=>s.toLowerCase();
export const palindromeKey=s=>s.replace(/[^A-Za-z]/g,"").toLowerCase();
const keyId=s=>"en:"+encodeURIComponent(lookupKey(s));
async function unzip(bytes){
  if(typeof DecompressionStream!=="function") throw Error("gzip decompression unavailable");
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
// Narrow, strict reader of the ORIGINAL wordfreq cBpack MessagePack structure.
// No copied wordfreq code, no generated CSV or merged proprietary database.
export function decodeCBPack(bytes){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let at=0;
  const n=(length)=>{if(at+length>bytes.length)throw Error("Truncated cBpack");};
  const u8=()=>{n(1);return d.getUint8(at++);};
  const u16=()=>{n(2);let x=d.getUint16(at);at+=2;return x;};
  const u32=()=>{n(4);let x=d.getUint32(at);at+=4;return x;};
  const str=k=>{n(k);const x=dec.decode(bytes.subarray(at,at+k));at+=k;return x;};
  const arr=k=>{if(k>1000000)throw Error("Unexpected cBpack length");return Array.from({length:k},read);};
  const map=k=>{let x=Object.create(null);for(let i=0;i<k;i++){const k=read();if(typeof k!=="string")throw Error("Expected string key");x[k]=read();}return x;};
  function read(){
    let t=u8();
    if(t<128)return t;
    if((t&224)===160)return str(t&31);
    if((t&240)===144)return arr(t&15);
    if((t&240)===128)return map(t&15);
    switch(t){
      case 0xcc:return u8();case 0xcd:return u16();case 0xce:return u32();
      case 0xd9:return str(u8());case 0xda:return str(u16());case 0xdb:return str(u32());
      case 0xdc:return arr(u16());case 0xdd:return arr(u32());case 0xde:return map(u16());case 0xdf:return map(u32());
      default:throw Error("Unsupported cBpack MessagePack type: "+t);
    }
  }
  const bins=read();
  if(at!==bytes.length||!Array.isArray(bins)||bins[0]?.format!=="cB"||bins[0]?.version!==1)throw Error("Invalid cBpack");
  const f=new Map();
  for(let i=1;i<bins.length;i++){
    if(!Array.isArray(bins[i]))throw Error("Invalid frequency bin");
    for(const word of bins[i]){if(typeof word!=="string")throw Error("Invalid frequency token");f.set(word,900-(i-1));}
  }
  return f;
}
const ESDB_POS={n:["NOUN"],pl:["NOUN"],v:["VERB"],n_v:["NOUN","VERB"],m:["NOUN","VERB"],aj:["ADJ"],av:["ADV"],aj_av:["ADJ","ADV"],a:["ADJ","ADV"],pn:["PRON"],pp:["ADP"],c:["CONJ"],d:["DET"],i:["INTJ"]};
const SPEC_POS=[[1,"ADJ"],[2,"ADV"],[4,"AUX"],[8,"COMPL"],[16,"CONJ"],[32,"DET"],[64,"AUX"],[128,"NOUN"],[256,"ADP"],[512,"PRON"],[1024,"VERB"]];
const WN_POS={n:"NOUN",v:"VERB",a:"ADJ",s:"ADJ",r:"ADV"};
function esdbPos(row){
  const pos=row[4];
  if(/^v/.test(pos))return ["VERB"];
  if(/^n/.test(pos))return ["NOUN"];
  if(/^aj/.test(pos))return ["ADJ"];
  if(/^av/.test(pos))return ["ADV"];
  return ESDB_POS[row[3]]??[];
}
function esdbObservation(r){return {source:"esdb",surface:r[0],lemma:r[1],pos:esdbPos(r),rawPos:r[4],rawBasePos:r[3],lemmaPos:r[2],posClass:r[5],definitionNote:r[6],usageNote:r[7],groupRank:r[8],entryRank:r[9],groupId:r[10],wordId:r[11],variants:r[12],status:["m","a"].includes(r[3])?"ambiguous-source-label":"source-attested"};}
function specObservation(r){return {source:"specialist",surface:r[0],pos:SPEC_POS.filter(([bit])=>(r[1]&bit)!==0).map(x=>x[1]),categoryBits:r[1],inflectionBits:r[2],eui:r[3],lemma:r[4],citation:r[5],status:"source-attested"};}
function wnObservations(surfaceMap){
  const result=[];
  for(const [surface,values] of Object.entries(surfaceMap??{}))for(const [pos,value] of Object.entries(values)){
    result.push({source:"wordnet",surface,lemma:surface,pos:WN_POS[pos]?[WN_POS[pos]]:[],rawPos:pos,senses:(value.sense??[]).map(s=>({id:s.id,synset:s.synset})),forms:value.form??[],status:"source-attested"});
  }
  return result;
}
export function createFederatedLexicon({read,legacy=null}){
  if(typeof read!=="function")throw new TypeError("read(path) is required");
  const packs=new Map(), pending=new Map(), inverse=new Map();
  const versions={};
  let evidence;
  let compactPosBits=[];
  let prefixBuckets;
  async function load(name){
    if(!Object.hasOwn(sources,name))throw Error("Unknown data pack: "+name);
    if(packs.has(name))return;
    if(!pending.has(name)){
      pending.set(name,(async()=>{
        const raw=await unzip(await read(sources[name]));
        let data;
        if(name==="wordfreq")data=decodeCBPack(raw);
        else {const p=JSON.parse(dec.decode(raw));
          const source=name==="syntax"?"specialist":name==="synsets"?"wordnet":name;
          if(p.source!==source||p.schemaVersion!=="0.2.0")throw Error("Pack metadata mismatch: "+name);
          versions[name]=p.version;
          data=p.data;
          if(name==="core"){if(!Array.isArray(p.posBits))throw Error("Missing core POS legend");compactPosBits=p.posBits;}
          if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Invalid pack data");
        }
        packs.set(name,data);
      })().finally(()=>pending.delete(name)));
    }
    await pending.get(name);
  }
  const rows=(name,key)=>{const p=packs.get(name);return p&&Object.hasOwn(p,key)?p[key]:undefined;};
  function frequency(surface) {
    const key=lookupKey(surface), wordfreq=packs.get("wordfreq");
    return /^[a-z]+$/.test(key)&&wordfreq?.has(key) ? wordfreq.get(key)/100 : null;
  }
  return Object.freeze({
    frequency,
    wordConstraintRecord(surface){
      const k=lookupKey(surface);
      return {id:keyId(surface),lookupKey:k,surface,analyses:[
        ...(rows('esdb',k)??[]).map(esdbObservation),...(rows('specialist',k)??[]).map(specObservation)
      ]};
    },
    pronunciationPhones(surface){return rows("cmudict",lookupKey(surface))??null;},
    load,loaded:name=>packs.has(name),unload:name=>{if(pending.has(name))throw Error("Cannot unload in-flight pack");packs.delete(name);inverse.delete(name);if(name==="core")prefixBuckets=undefined;},
    async prepare(names=["esdb","specialist"]){await Promise.all(names.map(load));},
    async prepareMorphology(){
      await Promise.all(["esdb","specialist"].map(load));
      if(evidence) return;
      const manifest=JSON.parse(dec.decode(await read("manifest.json")));
      const meta=manifest.packs.find(p=>p.path==="specialist/pronouns-v0.4.json");
      if(!meta || meta.path!=="specialist/pronouns-v0.4.json" || meta.schemaVersion!=="0.4.0" ||
        meta.sourceVersion!==versions.specialist || meta.inflectionInputSha256!=="5cc5edc9c56be70fd5e46ea54a6e5f7bb9be56226c8989caa4fc647d46ef11ba" ||
        meta.inputSha256!=="259d0283ebe7b027be730538d2c77c10f13f09bb824106306fbf5838d0a629f5")
        throw Error("Morphology release metadata mismatch");
      const bytes=await read(meta.path);
      const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
      const hex=Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
      if(bytes.length!==meta.bytes||hex!==meta.sha256) throw Error("Morphology resource integrity mismatch");
      const payload=JSON.parse(dec.decode(bytes));
      for(const k of ["schemaVersion","sourceVersion","inputSha256","inflectionInputSha256"])
        if(payload[k]!==meta[k]) throw Error("Morphology resource metadata mismatch: "+k);
      if(!payload.records || Array.isArray(payload.records) || typeof payload.records!=="object" ||
        Object.keys(payload.records).length!==meta.rows) throw Error("Morphology record inventory mismatch");
      evidence=payload.records;
    },
    morphology(surface){
      if(!evidence||!packs.has("esdb")||!packs.has("specialist")) return {schemaVersion:"0.4.0",status:"not-loaded",readings:[]};
      const key=lookupKey(surface);
      const observations=[...(rows("esdb",key)??[]).map(esdbObservation),...(rows("specialist",key)??[]).map(specObservation)];
      return {schemaVersion:"0.4.0",status:observations.length?"available":"no-record",
        sources:Object.fromEntries(["esdb","specialist"].map(s=>[s,rows(s,key)?"source-attested":"no-record"])),readings:observations.flatMap(o=>morphologyReadings(o,versions,evidence))};
    },
    get(surface){
      if(typeof surface!=="string"||!surface.trim())return null;
      const k=lookupKey(surface), old=legacy?.get(surface)??null;
      const es=(rows("esdb",k)??[]).map(esdbObservation);
      const sp=(rows("specialist",k)??[]).map(specObservation);
      const wn=wnObservations(rows("wordnet",k));
      const analyses=[...es,...sp,...wn];
      const pronunciations=rows("cmudict",k)??null;
      // Exact ASCII single-token lookup only, not wordfreq's general text/tokenizer API.
      const zipf=frequency(k);
      if(!old&&!analyses.length&&!pronunciations&&zipf===null)return null;
      const pos=[...new Set([...analyses.flatMap(x=>x.pos),...(old?.pos??[]).map(x=>x.tag)])].sort();
      return {schemaVersion:"0.2.0",id:keyId(surface),surface:old?.surface??analyses[0]?.surface??surface,lookupKey:k,palindromeKey:palindromeKey(surface),
        pos,analyses,legacy:old,phonetics:pronunciations,frequency:zipf===null?null:{source:"wordfreq",zipf,method:"exact-ascii-token"},
        coverage:Object.fromEntries(["esdb","specialist","wordnet","cmudict","wordfreq"].map(name=>[name,!packs.has(name)?"not-loaded":name==="wordfreq"?(zipf===null?"unknown":"source-attested"):rows(name,k)?"source-attested":"unknown"]))};
    },
    syntax(eui){return rows("syntax",eui)??null;},synset(id){return rows("synsets",id)??null;},
    // Search universe: old dictionary plus configurable ESDB threshold; no unchecked
    // automatic admission of medical, WordNet, frequency-only or phonetic-only tokens.
    *candidateKeys({maxSize=70}={}){
      if(maxSize===70&&packs.has("core")){yield* Object.keys(packs.get("core"));return;}
      if(!packs.has("esdb"))throw Error("Load esdb before generating candidates");
      const seen=new Set();
      if(legacy)for(const r of legacy){seen.add(r.lookupKey);yield r.lookupKey;}
      for(const [key,list] of Object.entries(packs.get("esdb"))){
        if(seen.has(key))continue;
        if(list.some(r=>/^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(r[0])&&r[12].some(v=>v[0]<=maxSize&&!["nonword","wordpart"].includes(v[6])))){seen.add(key);yield key;}
      }
    },
    // Best uses case-insensitive NFC spelling constraints on representative surfaces.
    // Append in the same order as candidateKeys(), including integer-like object keys.
    *prefixKeys(prefix){
      const core=packs.get("core");
      if(!core)throw Error("Prepare core before searching prefixes");
      const fold=s=>s.normalize("NFC").toLowerCase().normalize("NFC");
      if(!prefixBuckets){
        prefixBuckets=new Map();
        for(const key of Object.keys(core)){
          const head=fold(core[key][0])[0];
          if(!prefixBuckets.has(head))prefixBuckets.set(head,[]);
          prefixBuckets.get(head).push(key);
        }
      }
      const query=fold(prefix);
      for(const key of prefixBuckets.get(query[0])??[]){
        if(fold(core[key][0]).startsWith(query))yield key;
      }
    },
    searchRecord(surface){
      const k=lookupKey(surface),r=rows("core",k);if(!r)return null;
      const tags=bits=>compactPosBits.filter((_,i)=>(bits&(1<<i))!==0);
      return {surface:r[0],lookupKey:k,legacyPosHints:tags(r[1]),esdbPos:tags(r[2]),specialistPos:tags(r[3]),pos:tags(r[1]|r[2]|r[3])};
    },
    // Derived-form lookup across loaded ESDB/SPECIALIST without interpreting raw
    // morphology codes as confirmed context. Build an inverse index only on demand.
    forms(lemma){
      const k=lookupKey(lemma), found=[];
      for(const [name,field,convert] of [["esdb",1,esdbObservation],["specialist",4,specObservation]]){
        const p=packs.get(name);if(!p)continue;
        if(!inverse.has(name)){const index=new Map();for(const list of Object.values(p))for(const r of list){const key=lookupKey(r[field]);if(!index.has(key))index.set(key,[]);index.get(key).push(r);}inverse.set(name,index);}
        for(const r of inverse.get(name).get(k)??[])found.push(convert(r));
      }
      return found;
    }
  });
}
