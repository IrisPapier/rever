// SPDX-License-Identifier: AGPL-3.0-only
import {readOptionalMoby} from './optional-moby-node.mjs';
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {openLexicalTools} from "./load-lexical-tools-node.mjs";
import {createPhoneticResolver} from "./phonetic-resolver.mjs";
// Call only on phonetic feature activation. No new dependency or startup work for other modules.
export async function openPhoneticResolver({lex,withMoby=false}={}){
 lex??=await openLexicalTools({withPhonetics:true});
 let moby={};
 let mobyStatus=withMoby?"missing":"disabled";
 if(withMoby){
   const dir=new URL("../../../data/phonetic-resolver/",import.meta.url);
   const meta=JSON.parse(await readFile(new URL("manifest.json",dir),"utf8"));
   const bytes=await readOptionalMoby(new URL("moby.json.gz",dir));
   if(bytes){
     if(bytes.length!==meta.bytes||createHash("sha256").update(bytes).digest("hex")!==meta.sha256)throw Error("Moby pack integrity mismatch");
     moby=JSON.parse(gunzipSync(bytes));
     mobyStatus="loaded";
   }
 }
 return Object.freeze({...createPhoneticResolver(lex,{moby}),mobyStatus});
}
