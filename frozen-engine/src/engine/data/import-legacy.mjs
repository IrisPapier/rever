// SPDX-License-Identifier: AGPL-3.0-only
// Node-only import adapter. Parses literal declarations; never executes HTML.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {buildLexicon} from "./lexicon.mjs";

const sha256 = text => createHash("sha256").update(text,"utf8").digest("hex");
export const defaultApp=new URL("../../../app/rever.html",import.meta.url);
export const manifestURL=new URL("./sources.json",import.meta.url);

export function parseLegacySources(html) {
  if (typeof html!=="string") throw new TypeError("HTML must be text");
  const groups=html.match(/^const wordGroups=(\{[\s\S]*?^\});\r?$/m);
  const spellings=html.match(/^const extraSpellings=("(?:[^"\\\r\n]|\\.)*");\r?$/m);
  if (!groups || !spellings) throw new Error("Missing or changed legacy vocabulary declarations");
  // The group declaration is a JSON literal except for an optional trailing comma.
  const parsed=JSON.parse(groups[1].replace(/,\s*\}$/,"}"));
  if (!parsed||typeof parsed!=="object"||Array.isArray(parsed)||Object.values(parsed).some(v=>typeof v!=="string")) {
    throw new Error("Unsupported vocabulary group data");
  }
  return {groups:parsed,spellings:JSON.parse(spellings[1]),hashes:{
    groups:sha256(groups[1]),spellings:sha256(spellings[1])
  }};
}

export function loadLegacyLexicon({app=defaultApp,manifest=manifestURL,customWords=[]}={}) {
  const sources=parseLegacySources(readFileSync(app,"utf8"));
  const expected=JSON.parse(readFileSync(manifest,"utf8"));
  for (const key of ["groups","spellings"]) {
    if (sources.hashes[key]!==expected.sourceBlocks[key].sha256) {
      throw new Error("Vocabulary source changed: "+key+"; review and update sources.json explicitly");
    }
  }
  return buildLexicon({...sources,customWords});
}
