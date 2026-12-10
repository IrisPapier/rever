// SPDX-License-Identifier: AGPL-3.0-only
import {readOptionalMoby} from './optional-moby-node.mjs';
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {createSpecialLexicon} from "./special-lexicon.mjs";
// Explicit optional dictionary loader; never loaded by existing lexical/phonetic loaders.
export async function openSpecialLexicon(){
 const dir=new URL("../../../data/special-lexicon/",import.meta.url);
 const manifest=JSON.parse(await readFile(new URL("manifest.json",dir),"utf8"));
 if(manifest.version!==1)throw Error("Unsupported manifest");
 const packs=[];
 for(const meta of manifest.packs){
  const b=meta.kind==="moby"?await readOptionalMoby(new URL(meta.path,dir)):await readFile(new URL(meta.path,dir));
  if(!b)continue;
  if(b.length!==meta.bytes||createHash("sha256").update(b).digest("hex")!==meta.sha256)throw Error("Pack integrity mismatch: "+meta.path);
  const p=JSON.parse(gunzipSync(b));if(p.version!==1||p.kind!==meta.kind)throw Error("Pack metadata mismatch");
  packs.push(p);
 }
 return Object.freeze({...createSpecialLexicon(packs),mobyStatus:packs.some(p=>p.kind==="moby")?"loaded":"missing"});
}
