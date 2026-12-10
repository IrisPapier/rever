// SPDX-License-Identifier: AGPL-3.0-only
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createStudio, InputError} from '../src/product/studio.mjs';
import {openHarper} from '../src/product/harper.mjs';
import {isAbsolute} from 'node:path';
import {createPersonalStore,personalLimit} from '../universe/personal-store.mjs';
import {serveWorkbench} from '../integration/workbench.mjs';

const root = new URL('../',import.meta.url);
const universe = process.argv.includes('--literary-universe');
const serveUniverse = universe && (await import('../universe/static.mjs')).serveUniverse;
const languageOrigin = universe && process.env.REVER_LANGUAGE_SERVICE;
const dataDirectory = universe && process.env.REVER_PERSONAL_DIRECTORY;
if (dataDirectory && !isAbsolute(dataDirectory)) throw Error('The personal data directory must be absolute.');
const personalStore = dataDirectory ? createPersonalStore(dataDirectory) : null;
const language = universe && (await import('../universe/language-service.mjs')).openLanguageService(languageOrigin);
const lock = JSON.parse(await readFile(new URL('integration/language-lock.json',root),'utf8'));
const publicOrigin = universe && process.env.REVER_PUBLIC_ORIGIN ? new URL(process.env.REVER_PUBLIC_ORIGIN) : null;
if (publicOrigin && (publicOrigin.protocol !== 'https:' || publicOrigin.origin !== process.env.REVER_PUBLIC_ORIGIN)) {
  throw new Error('REVER_PUBLIC_ORIGIN must be an exact HTTPS origin');
}
function originAllowed(request) {
  const {origin, host} = request.headers;
  if (!origin) return true;
  if (publicOrigin && host === publicOrigin.host) return origin === publicOrigin.origin;
  return /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/u.test(host) && origin === 'http://' + host;
}
const languageRoutes = {
  '/api/universe-verify':'verify','/api/universe-recommend':'recommend',
  '/api/universe-interpret':'interpret','/api/universe-rhyme':'rhyme','/api/universe-meaning':'meaning'
};
const port = universe ? 0 : Number(process.env.REVER_PORT ?? 8771);
if (!Number.isSafeInteger(port) || port<0 || port>65535) throw new Error('Invalid REVER_PORT');
const linter = await openHarper(process.env.REVER_HARPER,{reportSetupError:process.env.REVER_SCOPED_GRAMMAR==='1'});
const studio = await createStudio({linter,arm:process.env.REVER_ARM??'A',bestArm:process.env.REVER_BEST_ARM,indexedPrefix:process.env.REVER_INDEX_PREFIX==='1',
  strictRelative:process.env.REVER_STRICT_RELATIVE==='1',
  scopedGrammar:process.env.REVER_SCOPED_GRAMMAR==='1',scopedCompletion:process.env.REVER_SCOPED_COMPLETION==='1'});
const routes = {
  words:studio.findWords, best:studio.best, crossword:studio.findWords, dictionary:studio.dictionary,
  writing:studio.evaluate, check:studio.check, phrase:studio.phraseFinder,
  creative:input=>studio.phraseFinder(input,true), palindrome:input=>studio.evaluate(input,true)
};
const assets = {
  '/':['app/studio.html','text/html'],
  '/studio.css':['app/studio.css','text/css'],
  '/studio.mjs':['app/studio.mjs','text/javascript'],
  ...(universe && {
    '/language-mirror.mjs':['integration/mirror.mjs','text/javascript'],
    '/language-embed.js':['integration/language-embed.js','text/javascript'],
    '/constraint-controls.js':['integration/constraint-controls.js','text/javascript'],
    '/workbench-view.js':['integration/workbench-view.js','text/javascript'],
    '/language-embed.css':['integration/language-embed.css','text/css']
  }),
  '/palindrome':['app/rever.html','text/html'],
  '/palindrome-product.mjs':['app/palindrome-product.mjs','text/javascript'],
  '/app/rever.html':['app/rever.html','text/html'],
  '/src/engine/search/palindrome-adapter.mjs':['src/engine/search/palindrome-adapter.mjs','text/javascript'],
  '/src/engine/search/search-results.mjs':['src/engine/search/search-results.mjs','text/javascript'],
  ...Object.fromEntries(['interfaces','index','extensions','schema','readings'].map(id=>[
    '/src/engine/constraints/'+id+'.mjs',['src/engine/constraints/'+id+'.mjs','text/javascript']]))
};
const json = (response,status,body) => {
  response.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};
async function inputOf(request,limit=64000) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type']??'')) throw new InputError('json');
  let size=0;
  const chunks=[];
  for await (const chunk of request) {
    size+=chunk.length;
    if (size>limit) throw new InputError('size');
    chunks.push(chunk);
  }
  let value;
  try { value=JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new InputError('json'); }
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new InputError('json');
  return value;
}
const server=createServer(async (request,response)=>{
  response.setHeader('Cache-Control','no-store');
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('Referrer-Policy','no-referrer');
  response.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'");
  const pathname=new URL(request.url??'/','http://localhost').pathname;
  try {
    if (personalStore && pathname === '/api/personal-state') {
      const localHost = /^127[.]0[.]0[.]1:\d+$/u.test(request.headers.host ?? '');
      const crossOrigin = request.headers['sec-fetch-site'] &&
        !['same-origin','none'].includes(request.headers['sec-fetch-site']);
      if (!localHost || crossOrigin || !originAllowed(request) || request.headers['x-rever-local-data'] !== 'v1') {
        json(response,403,{error:'origin'});
        return;
      }
      try {
        if (request.method === 'GET') json(response,200,await personalStore.get());
        else if (request.method === 'POST') {
          const {ops} = await inputOf(request,personalLimit*3);
          const {status,state} = await personalStore.update(ops);
          json(response,status,state ?? {error:'invalid-or-too-large'});
        } else json(response,405,{error:'method'});
      } catch {
        json(response,503,{error:'personal-storage'});
      }
      return;
    }
    if (universe && request.method==='GET' && pathname==='/api/universe-tools') {
      const capabilities = language ? await language.capabilities() : {};
      json(response,200,{studio:true, wordContext:true, ...capabilities,
        ...(capabilities.build === lock.build && capabilities.apiVersion === lock.api &&
          capabilities.releaseProfile === lock.releaseProfile && {languageWorkbench:true})});
      return;
    }
    if (universe && languageOrigin && await serveWorkbench(request,response,pathname,languageOrigin,lock,inputOf,originAllowed,json)) return;
    if (universe && request.method==='POST' && Object.hasOwn(languageRoutes,pathname)) {
      if (!originAllowed(request)) {
        json(response,403,{error:'origin'});
        return;
      }
      const result = language ? await language[languageRoutes[pathname]](await inputOf(request)) : {error:'unavailable'};
      json(response, result.error === 'input' ? 400 : result.error === 'busy' ? 429 : result.error ? 503 : 200, result);
      return;
    }
    if (serveUniverse && await serveUniverse(request,response,pathname)) return;
    const page = universe && pathname === '/studio' ? '/' : pathname;
    if (request.method==='GET' && Object.hasOwn(assets,page)) {
      const [file,type]=assets[page];
      let body=await readFile(new URL(file,root));
      if (pathname==='/palindrome') {
        body=body.toString('utf8').replace(/<\/body>\s*$/i,'<script type="module" src="/palindrome-product.mjs"></script></body>');
      }
      response.writeHead(200,{'Content-Type':type+'; charset=utf-8'});
      response.end(body);
      return;
    }
    const route=pathname.slice('/api/'.length);
    if (pathname.startsWith('/api/') && request.method==='POST' && Object.hasOwn(routes,route)) {
      if (!originAllowed(request)) {
        json(response,403,{error:'origin'});
        return;
      }
      json(response,200,await routes[route](await inputOf(request)));
      return;
    }
    json(response,404,{error:'notFound'});
  } catch (error) {
    if (!(error instanceof InputError)) console.error(error);
    json(response,error instanceof InputError ? 400 : 500,{error:error instanceof InputError ? error.message : 'server'});
  }
});
if (process.env.REVER_SUPERVISED === '1') {
  process.stdin.once('end', () => server.close(() => process.exit(0)));
  process.stdin.resume();
}
server.listen(port,'127.0.0.1',()=>{
  console.log('Rêver · http://127.0.0.1:'+server.address().port);
  console.log(linter ? 'Harper enabled (local WASM)' : 'Harper unavailable · lexical spelling and local rule available');
});
