// SPDX-License-Identifier: AGPL-3.0-only
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const mime = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8', png: 'image/png',
  jpg: 'image/jpeg', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8'
};
export const publicAssets = Object.freeze([
  'universe/index.html', 'universe/universe.css', 'universe/brand.mjs', 'universe/app.mjs', 'universe/copy.mjs',
  'universe/domains.mjs', 'universe/scene.mjs', 'universe/navigation.mjs', 'universe/library.mjs',
  'universe/chinese-script.mjs', 'universe/literary-reading.mjs',
  'universe/editor-suggestions.mjs', 'universe/suggestions.mjs', 'universe/word-context.mjs', 'universe/rhyme.mjs', 'universe/verse.mjs',
  'universe/meaning.mjs', 'universe/studio-writing.mjs', 'universe/personal-keys.mjs', 'universe/personal-storage.mjs', 'universe/palindrome-settings.mjs',
  ...['works', 'selected-readings', 'introductions'].map(name => 'universe/catalog/' + name + '.mjs'),
  'universe/vendor/opencc-STCharacters.txt', 'universe/vendor/opencc-STPhrases.txt',
  ...['earth.png', 'earth-clouds.jpg', 'm51.jpg', 'ngc602.jpg', 'regions.json', 'orbit-icon.png'].map(name => 'universe/assets/' + name),
  ...['OrbitControls.js', 'globe-atmosphere.js', 'globe-coordinates.js', 'three.module.min.js',
    'three.core.min.js'].map(name => 'universe/vendor/' + name),
  'universe/licenses/three-LICENSE.txt', 'universe/licenses/three-globe-LICENSE.txt', 'universe/licenses/opencc-LICENSE.txt',
  'app/rever.html', 'app/palindrome-editor.html', 'app/palindrome-product.mjs', 'app/palindrome-studio.mjs', 'app/palindrome-notebook.mjs', 'app/palindrome-notebook-release.mjs', 'app/palindrome-notebook-worker.mjs', 'app/palindrome-studio.css',
  'integration/constraint-controls.js', 'data/mirror-notebook/lexicon.mjs',
  ...['index.html', 'NOTICE.md', 'manifest.json', 'licenses/CC-BY-SA-4.0.txt', 'licenses/LICENSE.txt',
    'licenses/NOTICE.md', 'licenses/UPSTREAM-README.md', 'licenses/core-ATTRIBUTION.md',
    'licenses/core-LEGACY-SCOWL-COPYRIGHT.txt', 'licenses/esdb-Copyright.txt',
    'licenses/specialist-ATTRIBUTION.md', 'licenses/specialist-TERMS.txt'].map(name => 'data/mirror-notebook/' + name),
  'src/engine/search/palindrome-adapter.mjs', 'src/engine/search/search-results.mjs',
  ...['interfaces', 'index', 'extensions', 'schema', 'readings'].map(name => 'src/engine/constraints/' + name + '.mjs')
]);
const files = new Set(publicAssets);

export async function serveUniverse(request, response, pathname) {
  if (!['GET', 'HEAD'].includes(request.method)) return false;
  if (pathname === '/' || pathname === '/universe') {
    response.writeHead(302, {Location: '/universe/'});
    response.end();
    return true;
  }
  const file = pathname === '/universe/' ? 'universe/index.html' : pathname.slice(1);
  if (!files.has(file)) return false;
  const body = await readFile(new URL(file, root));
  const cache = {};
  if (file.startsWith('universe/assets/')) {
    cache.ETag = '"' + createHash('sha256').update(body).digest('base64url') + '"';
    cache['Cache-Control'] = 'no-cache';
    const requested = request.headers?.['if-none-match']?.split(/\s*,\s*/);
    if (requested?.some(tag => tag === '*' || tag.replace(/^W\//, '') === cache.ETag)) {
      response.writeHead(304, cache);
      response.end();
      return true;
    }
  }
  response.writeHead(200, {
    ...cache,
    'Content-Type': mime[file.split('.').at(-1)],
    'Content-Length': body.length,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'"
  });
  response.end(request.method === 'HEAD' ? undefined : body);
  return true;
}
