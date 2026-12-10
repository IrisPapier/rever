// SPDX-License-Identifier: AGPL-3.0-only
import {readOptionalMoby} from './optional-moby-node.mjs';
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {createSpecialLexicon} from "./special-lexicon.mjs";
import {createAbbreviationProfile} from "./abbreviation-profile.mjs";
const root=new URL("../../../data/",import.meta.url);
const sha=b=>createHash("sha256").update(b).digest("hex");
export async function openAbbreviationLexicon({profile="general",includeWikidata=true}={}){
 if(!["general","professional","all"].includes(profile))throw Error("Unknown abbreviation profile");
 const oldDir=new URL("special-lexicon/",root),newDir=new URL("abbreviation-profile/",root);
 const om=await readFile(new URL("manifest.json",oldDir)),nm=JSON.parse(await readFile(new URL("manifest.json",newDir),"utf8")),old=JSON.parse(om);
 if(nm.version!==1||old.version!==1||sha(om)!==nm.oldManifestSha256)throw Error("Manifest mismatch");
 const selected=profile==="general"?old.packs.filter(x=>["esdb","moby","usage"].includes(x.kind)):old.packs;
 const next=nm.packs.filter(x=>profile==="general"&&["specialist","targets"].includes(x.kind)||includeWikidata&&profile!=="professional"&&x.kind==="wikidata");
 const packs=[],wd=[];let bytes=0;
 for(const [dir,metas] of [[oldDir,selected],[newDir,next]])for(const p of metas){
  const b=p.kind==="moby"?await readOptionalMoby(new URL(p.path,dir)):await readFile(new URL(p.path,dir));
  if(!b)continue;
  bytes+=b.length;
  if(b.length!==p.bytes||sha(b)!==p.sha256)throw Error("Pack integrity mismatch");
  const x=JSON.parse(gunzipSync(b));if(x.version!==1||x.kind!==p.kind)throw Error("Pack metadata mismatch");
  if(x.kind==="wikidata")wd.push(...x.data);else packs.push(x);
 }
 const api=createAbbreviationProfile(createSpecialLexicon(packs),wd,profile);
 return Object.freeze({...api,compressedBytes:bytes,mobyStatus:packs.some(p=>p.kind==="moby")?"loaded":"missing"});
}
