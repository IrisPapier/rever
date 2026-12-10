// SPDX-License-Identifier: AGPL-3.0-only
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createFederatedLexicon} from "./federated-lexicon.mjs";
import {loadLegacyLexicon} from "./import-legacy.mjs";
export const defaultPackDirectory=new URL("../../../data/linguistic-packs/",import.meta.url);
export async function openExternalLexicon({directory=defaultPackDirectory,legacy=loadLegacyLexicon(),verify=true}={}){
  const manifest=JSON.parse(await readFile(new URL("manifest.json",directory),"utf8"));
  const files=new Map(manifest.packs.map(p=>[p.path,p]));
  const read=async path=>{
    if(path==="manifest.json") return new TextEncoder().encode(JSON.stringify(manifest));
    if(!files.has(path))throw Error("Unmanifested pack: "+path);
    const bytes=await readFile(new URL(path,directory));
    const record=files.get(path);
    if(verify&&(bytes.byteLength!==record.bytes||createHash("sha256").update(bytes).digest("hex")!==record.sha256))throw Error("Pack integrity mismatch: "+path);
    return bytes;
  };
  return createFederatedLexicon({read,legacy});
}
