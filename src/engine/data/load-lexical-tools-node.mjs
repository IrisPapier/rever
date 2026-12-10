// SPDX-License-Identifier: AGPL-3.0-only
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {openExternalLexicon} from "./load-external-node.mjs";
import {createLexicalTools,createNameLexicon} from "./lexical-tools.mjs";
export async function openLexicalTools({base:provided,userNames=createNameLexicon(),withPhonetics=false,withNames=true,withSupplement=true}={}){
  const dir=new URL("../../../data/lexical-tools/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",dir),"utf8"));
  const read=async name=>{const path=name+".json.gz",meta=manifest.packs.find(x=>x.path===path);if(!meta)throw Error("Unmanifested pack");const b=await readFile(new URL(path,dir));if(b.length!==meta.bytes||createHash("sha256").update(b).digest("hex")!==meta.sha256)throw Error("Integrity mismatch");return JSON.parse(gunzipSync(b));};
  const base=provided??await openExternalLexicon({legacy:null});
  await base.load("core");
  if(withPhonetics)await base.load("cmudict");
  return createLexicalTools({base,userNames,quality:await read("quality"),names:withNames?await read("names"):{},ipa:withPhonetics&&withSupplement?await read("ipa-supplement"):{},inferred:withPhonetics&&withSupplement?await read("inferred-pronunciation"):{}});
}
