// SPDX-License-Identifier: AGPL-3.0-only
// Offline reconstruction of the two frozen Notebook arrays from verified packs.
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// Run either in the private repository or the flat materialized distribution.
const product = new URL(existsSync(new URL('../frozen-engine', import.meta.url)) ? '../' : '../product/', import.meta.url);
const {openExternalLexicon} = await import(new URL('frozen-engine/src/engine/data/load-external-node.mjs', product));
const {grammarLexicon} = await import(new URL('frozen-engine/src/product/grammar.mjs', product));
const lex = await openExternalLexicon({legacy:null});
await lex.prepare(['core', 'wordfreq']);
const entries = [];
for (const word of lex.candidateKeys()) {
  if (!/^[a-z]{1,16}$/.test(word) || (word.length === 1 && !['a','i'].includes(word))) continue;
  const f = lex.frequency(word) ?? 0;
  if (f < (word.length === 2 ? 4.8 : 3.2) || (word !== 'i' && lex.searchRecord(word)?.surface !== word)) continue;
  entries.push([word,f]);
}
entries.sort((a,b) => b[1] - a[1] || a[0].length - b[0].length);
const words = entries.map(([word]) => word);

await lex.prepare(['esdb','specialist']);
const lookup = grammarLexicon(lex);
const records = [];
for (const word of lex.candidateKeys()) {
  if (!/^[a-z]{1,20}$/.test(word)) continue;
  const f = lex.frequency(word) ?? 0;
  if (f < 3.2 || (word !== 'i' && lex.searchRecord(word)?.surface !== word)) continue;
  const r = lookup({key:word,surface:word});
  const tags = [
    r.pos.has('NOUN'), r.pos.has('ADJ'),
    r.nouns.some(n => n.morphology?.number === 'plural'),
    r.nouns.some(n => n.morphology?.number === 'singular'),
    r.verbs.some(v => ['base','infinitive'].includes(v.morphology?.verbForm)),
    r.verbs.some(v => v.morphology?.tense === 'present' && v.morphology.person === 'third'),
    r.verbs.some(v => v.morphology?.tense === 'past' && v.morphology.verbForm === 'finite')
  ];
  records.push([word,f,tags.reduce((bits,yes,i) => yes ? bits | (1 << i) : bits, 0)]);
}
const output = '// Derived linguistic data. See NOTICE.md and licenses/.\n' +
  'export const readRecords=()=>' + JSON.stringify(records) + ';\nexport const vocabulary=' + JSON.stringify(words) + ';\n';
const digest = createHash('sha256').update(output).digest('hex');
if (digest !== '1c31e791b9dea66bebb1ec882208b3389dce3f2c9794012b98e5839c13b27577') throw Error('Notebook data differs from release: ' + digest);
await writeFile(process.argv[2] ?? new URL('data/mirror-notebook/lexicon.mjs', product), output);
