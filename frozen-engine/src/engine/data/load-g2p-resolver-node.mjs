// SPDX-License-Identifier: AGPL-3.0-only
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {openLexicalTools} from "./load-lexical-tools-node.mjs";
import {openPhoneticResolver} from "./load-phonetic-resolver-node.mjs";
import {createG2P} from "./g2p-model.mjs";
import {createG2PResolver} from "./g2p-resolver.mjs";
export async function openG2PResolver({lex,base,withMoby=false}={}){
 lex??=await openLexicalTools({withPhonetics:true});
 base??=await openPhoneticResolver({lex,withMoby});
 const dir=new URL("../../../data/g2p/",import.meta.url);
 const manifest=JSON.parse(await readFile(new URL("manifest.json",dir),"utf8")),bytes=await readFile(new URL("model.json.gz",dir));
 if(bytes.length!==manifest.bytes||createHash("sha256").update(bytes).digest("hex")!==manifest.sha256)throw Error("G2P model integrity mismatch");
 return createG2PResolver(base,createG2P(JSON.parse(gunzipSync(bytes)),manifest.gate),lex);
}
