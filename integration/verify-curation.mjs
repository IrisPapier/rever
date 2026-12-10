// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {archived, references, works} from '../universe/catalog/works.mjs';
import {introductions} from '../universe/catalog/introductions.mjs';
import {findWork} from '../universe/library.mjs';
import {passageReadings} from '../universe/literary-reading.mjs';

const lock = JSON.parse(await readFile(new URL('./curation-lock.json', import.meta.url), 'utf8'));
for (const [path, digest] of Object.entries(lock.admittedSha256)) {
  const contents = await readFile(new URL('../' + path, import.meta.url));
  assert.equal(createHash('sha256').update(contents).digest('hex'), digest, path);
}
const records = [...works, ...archived, ...references];
const fields = new Set([
  'id', 'title', 'titleEn', 'titleZh', 'author', 'authorZh', 'language', 'regions',
  'galaxies', 'form', 'year', 'yearApproximate', 'period', 'periodRange', 'sourceWorkId',
  'excerptOf', 'constraints', 'display', 'text', 'source', 'rights', 'translations'
]);
const editionFields = ['coverage', 'license', 'licenseUrl', 'text', 'translator', 'url', 'version'];
const editionIds = [];
assert.equal(new Set(records.map(work => work.id)).size, records.length);
for (const work of records) {
  assert(Object.keys(work).every(field => fields.has(field)), work.id);
  assert.equal(findWork(work.id), work);
  assert.equal(new URL(work.source.url).protocol, 'https:', work.id);
  assert.equal(work.text, null, work.id);
  assert.equal(work.rights.status, 'source-link', work.id);
  if (work.excerptOf) assert(findWork(work.excerptOf), work.id);
  if (work.sourceWorkId) assert(findWork(work.sourceWorkId), work.id);
  const readings = passageReadings(work);
  if (!work.translations) {
    assert.equal(work.display, 'link', work.id);
    assert.deepEqual(readings, [], work.id);
    continue;
  }
  assert.equal(work.display, 'excerpt', work.id);
  assert.deepEqual(Object.keys(work.translations), ['en'], work.id);
  const {en} = work.translations;
  assert.deepEqual(Object.keys(en).sort(), editionFields, work.id);
  assert.equal(en.license, 'Public Domain', work.id);
  assert.equal(en.translator, 'World English Bible translation team', work.id);
  assert.equal(new URL(en.url).hostname, 'ebible.org', work.id);
  assert.equal(readings.length, 1, work.id);
  assert.equal(readings[0].text, en.text, work.id);
  editionIds.push(work.id);
}
assert.deepEqual(Object.keys(introductions), []);
assert.deepEqual(editionIds.sort(), lock.englishEditionIds);
assert.deepEqual({
  visible:works.length, archived:archived.length, references:references.length,
  linkOnly:records.length-editionIds.length, englishExcerpts:editionIds.length,
  originalTexts:records.filter(work=>work.text).length, introductions:Object.keys(introductions).length
}, lock.counts);
console.log(JSON.stringify({edition:lock.edition,counts:lock.counts,admittedSha256:lock.admittedSha256}, null, 2));
