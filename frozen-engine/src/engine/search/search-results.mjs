// SPDX-License-Identifier: AGPL-3.0-only
// Shared transport for the core word inventory and the existing bounded palindrome trie.
import {createConstraintPlan, createSearchCandidate} from '../constraints/interfaces.mjs';

function limit(value, name) {
  if (value !== Infinity && (!Number.isSafeInteger(value) || value < 0))
    throw new RangeError(name + ' must be a nonnegative integer or Infinity');
}

const usesReadings = constraints => constraints.some(c => ['pos','lemma','morphology'].includes(c.kind));

// Application entry point. Validate the complete conjunction before performing pack I/O.
export function searchWords(options) {
  return searchInventory(options,false);
}

// Best consumes the bounded list and overflow bit. General search callers also
// use traversal counts and coverage, and retain their original exhaustive path.
export async function searchBestFallback(options,indexed) {
  const {candidates,outputLimited}=await searchInventory(options,indexed);
  return {candidates,outputLimited};
}

async function searchInventory({lexicon, constraints, maxVisited, maxResults, recordFor},bestFallback) {
  const targetId = 'word';
  const plan = createConstraintPlan({id:'word-search', targets:[{id:targetId, constraints}]});
  limit(maxVisited === undefined ? Infinity : maxVisited, 'maxVisited');
  limit(maxResults === undefined ? Infinity : maxResults, 'maxResults');
  const packs = usesReadings(plan.definition.targets[0].constraints) ? ['core','esdb','specialist'] : ['core'];
  await lexicon.prepare(packs);
  const prefix=bestFallback && constraints.find(c=>c.kind==='startsWith' && c.strength==='hard' &&
    !c.params.orthography.caseSensitive && c.params.text.length);
  if(prefix && lexicon.prefixKeys && maxVisited===undefined){
    const keys=lexicon.prefixKeys(prefix.params.text);
    return collectCore({lexicon,plan,targetId,maxResults,recordFor},keys,true);
  }
  return searchCoreWords({lexicon, plan, targetId, maxVisited, maxResults, recordFor});
}

export function searchCoreWords(options) {
  return collectCore(options);
}

function collectCore({lexicon, plan, targetId, maxVisited = Infinity, maxResults = Infinity, recordFor}, keys, stopAtOverflow=false) {
  limit(maxVisited, 'maxVisited');
  limit(maxResults, 'maxResults');
  if (!lexicon.loaded('core')) throw new Error('Prepare core before searching its representative surfaces');
  const targets = plan.definition.targets;
  if (targets.length !== 1 || targets[0].id !== targetId)
    throw new TypeError('Core word search requires one matching word target');
  const needsReadings = usesReadings(targets[0].constraints);
  const candidates = [];
  let visited = 0, retained = 0, coverage = 'exhausted';
  for (const key of keys ?? lexicon.candidateKeys()) {
    if (visited === maxVisited) { coverage = 'truncated'; break; }
    visited++;
    const row = lexicon.searchRecord(key);
    const record = needsReadings ? (recordFor?recordFor(row.surface):lexicon.get(row.surface)) : null;
    const candidate = createSearchCandidate({id:'core:'+key, surface:row.surface, record,
      provenance:{source:'core', reference:key}});
    const check = plan.inspectCandidate({targetId, candidate});
    if (check.disposition === 'reject') continue;
    retained++;
    if (candidates.length < maxResults) candidates.push({text:row.surface, check});
    else if(stopAtOverflow) { coverage='truncated'; break; }
  }
  return {scope:'core-representative-surfaces', coverage, visited, unit:'keys',
    budget:Number.isFinite(maxVisited) ? maxVisited : null, outputLimited:retained > candidates.length, candidates};
}

export function searchPalindromeTrie({adapter, parts, dictionary, literary = false, mode = 'sentence', existing = [], options}) {
  const {result, checks} = adapter.run('exploreTrie', [parts,dictionary,literary,mode,existing], options);
  const candidates = [];
  for (const [index, row] of result.rows.entries()) {
    const check = checks?.[index] ?? null;
    if (check?.disposition !== 'reject') candidates.push({text:row.label, check, row});
  }
  return {scope:'legacy-mirror-trie', coverage:!result.eligible ? 'inapplicable' : result.truncated ? 'truncated' : 'exhausted',
    visited:result.visited, unit:'states', budget:30000, outputLimited:result.unique > result.rows.length,
    generated:result.unique, candidates};
}
