// SPDX-License-Identifier: AGPL-3.0-only
import {matchesRelease} from './release-profile.mjs';
import {Readable} from 'node:stream';

const routes = new Set(['capabilities', 'recommend', 'verify', 'evaluate', 'dictionary', 'interpret', 'compare']);
const scripts = /<\/script>\s*<\/html>\s*$/u;
const extras = '<script type="module" src="/language-embed.js"></script></html>';

export async function serveWorkbench(request, response, pathname, origin, lock, inputOf, allowOrigin, json) {
  const page = pathname === '/language-workbench';
  if (!page && !pathname.startsWith('/v1/')) return false;
  const route = pathname.slice(4);
  if ((page || route === 'capabilities') ? request.method !== 'GET' : request.method !== 'POST' || !routes.has(route)) {
    json(response, 404, {state: 'error', message: 'Unknown route'});
    return true;
  }
  if (!allowOrigin(request)) {
    json(response, 403, {state: 'error', message: 'Origin not allowed'});
    return true;
  }
  const payload = request.method === 'POST' ? await inputOf(request) : undefined;
  if (route === 'recommend' && payload?.studio === 'best') delete payload.brief;
  const controller = new AbortController();
  response.once('close',() => controller.abort());
  const signal = ms => AbortSignal.any([controller.signal,AbortSignal.timeout(ms)]);
  try {
    const health = await fetch(new URL('/v1/capabilities', origin), {redirect: 'error', signal: signal(1500)});
    const capabilities = health.ok && await health.json();
    if (!matchesRelease(lock, capabilities) ||
        capabilities.releaseProfile !== lock.releaseProfile) throw Error('Language build unavailable');
    if (route === 'capabilities' && !page) {
      json(response, 200, capabilities);
      return true;
    }
    const wantsStream = request.headers.accept === 'application/x-ndjson';
    const upstream = await fetch(new URL(page ? '/' : pathname, origin), {
      redirect: 'error', signal: signal(page ? 6000 : 95000),
      ...(payload && {method: 'POST', body: JSON.stringify(payload), headers: {
        'Content-Type': 'application/json', Accept: wantsStream ? 'application/x-ndjson' : 'application/json'
      }})
    });
    if (page) {
      const html = await upstream.text();
      if (!upstream.ok || !scripts.test(html)) throw Error('Unexpected language workbench format');
      const shell = html.replace('<html lang="en">', '<html lang="en" class="rever-embedded">')
        .replace('<style>', '<link rel="stylesheet" href="/language-embed.css"><style>')
        .replace('<label id="rules-control">', '<label id="rules-control" data-product-raw>')
        .replace('<label id="filters-control">', '<label id="filters-control" data-product-raw>')
        .replace('<label>Preferred words (optional)', '<label data-product-raw>Preferred words (optional)')
        .replace('<details><summary>Evidence and candidate trace', '<details data-product-raw><summary>Evidence and candidate trace')
        .replace(/function warmBest\(\)\{\n[^\n]+\n\}\n/u, '')
        .replace(/warmBest\(\);?/gu, '')
        .replace("(kind==='best'&&mode==='guided')||", "")
        .replace("$('brief').value=saved?.brief??'';", "$('brief').value=kind==='best'?'':(saved?.brief??'');")
        .replace("if((!q.meaning||slotCue)&&!$('brief-control').hidden",
          "if(kind!=='best'&&(!q.meaning||slotCue)&&!$('brief-control').hidden")
        .replace("if(row.expressionEvidence?.match&&row.expressionEvidence.match!=='proposed match')related.append(li);",
          "window.reverProductPresentCandidate?.(li,row);\n   if(row.expressionEvidence?.match&&row.expressionEvidence.match!=='proposed match')related.append(li);")
        .replace("details.open=continued||!list.childElementCount||Boolean(rows[0]?.mirrorEvidence);",
          "details.open=continued&&!list.childElementCount;")
        .replace(/^ if\(r\.(?:routing|mode)\)\$\('state'\)\.textContent\+=[^\n]+\n/gmu, '')
        .replace(/\$\('state'\)\.textContent=\[r\.state[^\n]+/u,
          "$('state').textContent=window.reverProductStatus?.(r) ?? '';")
        .replace("if(q.mode==='auto')delete q.mode;", "Object.assign(q,window.reverProductRecommendation?.());\n if(q.mode==='auto')delete q.mode;");
      response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
      const rendered = shell
        .replace(/['"]failed['"], *['"]skipped['"], *['"]partial['"], *['"]unavailable['"]/,
          "'failed','skipped','partial','unavailable','loading'")
        .replace('<h1>RÊVER</h1>', '<h1>RÊVER</h1>' + (lock.releaseProfile === 'gguf-base'
          ? '<p role="status">Windows CPU · Compatible language mode / 兼容语言模式</p>' : ''));
      response.end(rendered.replace(scripts, '</script>' + extras));
      return true;
    }
    const type = upstream.headers.get('content-type')?.split(';')[0];
    if (!['application/json', 'application/x-ndjson'].includes(type) || !upstream.body) throw Error('Invalid language response');
    const retry = upstream.headers.get('retry-after');
    response.writeHead(upstream.status, {'Content-Type': type + '; charset=utf-8', ...(retry && {'Retry-After': retry})});
    const stream = Readable.fromWeb(upstream.body);
    response.on('close', () => stream.destroy());
    stream.on('error', () => response.destroy());
    stream.pipe(response);
  } catch {
    if (!response.destroyed) json(response, 503, {state: 'error', message: 'The pinned local language service is unavailable. Your draft is unchanged.'});
  }
  return true;
}
