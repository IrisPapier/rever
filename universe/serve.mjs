// SPDX-License-Identifier: AGPL-3.0-only
import {createServer} from 'node:http';
import {serveUniverse} from './static.mjs';

const server = createServer(async (request, response) => {
  try {
    const {pathname} = new URL(request.url, 'http://127.0.0.1');
    if (request.method === 'GET' && pathname === '/api/universe-tools') {
      response.writeHead(200, {'Content-Type': 'application/json; charset=utf-8'});
      response.end(JSON.stringify({studio: false}));
      return;
    }
    if (await serveUniverse(request, response, pathname)) return;
    response.writeHead(404);
  } catch (error) {
    console.error(error.message);
    response.writeHead(500);
  }
  response.end();
});
server.listen(0, '127.0.0.1', () => {
  console.log('Rêver · http://127.0.0.1:' + server.address().port + '/universe/');
});
