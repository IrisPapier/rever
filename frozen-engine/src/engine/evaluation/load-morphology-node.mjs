// SPDX-License-Identifier: AGPL-3.0-only
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createEvaluator} from './index.mjs';

const lock = JSON.parse(await readFile(new URL('./morphology.lock.json',import.meta.url),'utf8'));
export async function openMorphologyEvaluator(repositoryRoot) {
  const root=resolve(repositoryRoot);
  for(const [path,expected] of Object.entries(lock.files)){
    const bytes=await readFile(join(root,path));
    const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    if(sha!==expected) throw Error('Frozen B file mismatch: '+path);
  }
  const directory=pathToFileURL(join(root,'data','linguistic-packs')+'/');
  const manifest=JSON.parse(await readFile(new URL('manifest.json',directory),'utf8'));
  for(const [path,hash] of Object.entries(lock.packs)){
    if(manifest.packs.find(p=>p.path===path)?.sha256!==hash) throw Error('Frozen pack manifest mismatch: '+path);
  }
  const {openExternalLexicon}=await import(pathToFileURL(join(root,'src/engine/data/load-external-node.mjs')));
  const lex=await openExternalLexicon({directory,legacy:null,verify:true});
  await lex.prepare(['esdb','specialist']);
  return createEvaluator({lexicon:{get:lex.get,sourceVersions:manifest.sources}});
}
