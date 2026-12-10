// SPDX-License-Identifier: AGPL-3.0-only
import {copyFile, mkdir, realpath, writeFile} from 'node:fs/promises';
import {basename, dirname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {publicAssets} from './static.mjs';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
if (!process.argv[2]) throw new Error('Usage: node universe/export.mjs <new directory within the repository>');
const requested = resolve(process.argv[2]);
const parent = await realpath(dirname(requested));
const target = join(parent, basename(requested));
const pathFromRoot = relative(root, target);
if (!pathFromRoot || pathFromRoot === '..' || pathFromRoot.startsWith('..' + sep)) {
  throw new Error('The export must be inside this repository');
}
await mkdir(target);

const sourceRecords = ['quote-concordance.tsv', 'curation.tsv', 'CURATION.md', 'INTRODUCTIONS.md', 'expansion.json', 'EXPANSION.md'];
for (const path of [...publicAssets, 'universe/THIRD_PARTY.md', 'THIRD_PARTY_NOTICES.md',
  ...sourceRecords.map(name => 'universe/report/' + name)]) {
  await mkdir(dirname(join(target, path)), {recursive: true});
  await copyFile(join(root, path), join(target, path));
}
await mkdir(join(target, 'api'));
await writeFile(join(target, 'api/universe-tools'), '{"studio":false,"verify":false}\n');
await writeFile(join(target, 'index.html'), '<!doctype html>\n<meta charset="utf-8">\n<title>RÊVER · Literary Universe</title>\n<meta http-equiv="refresh" content="0; url=./universe/">\n<a href="./universe/">RÊVER · Literary Universe</a>\n');
console.log(target);
