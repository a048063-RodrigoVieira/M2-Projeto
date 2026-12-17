import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createStore } from './src/store.js';
import { createRoomService, HttpError, requireThat } from './src/rooms.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']]
]);

export function createApplication({ databasePath = resolve(root, 'data/tribunal.sqlite') } = {}) {
  const store = createStore(databasePath);
  const api = createRoomService(store);
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (path === '/api/health' && req.method === 'GET') return send(200, { status: 'ok', transport: 'polling' });
      if (path.startsWith('/api/')) {
        requireThat(['GET', 'POST'].includes(req.method), 405, 'Método não permitido.');
        let body = {};
        if (req.method === 'POST') {
          requireThat(req.headers['content-type']?.split(';')[0] === 'application/json', 415, 'É necessário enviar JSON.');
          if (req.headers.origin) requireThat(new URL(req.headers.origin).host === req.headers.host, 403, 'Origem não permitida.');
          const chunks = [];
          let bytes = 0;
          for await (const chunk of req) {
            bytes += chunk.length;
            requireThat(bytes <= 16384, 413, 'Pedido demasiado grande.');
            chunks.push(chunk);
          }
          try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'JSON inválido.'); }
          requireThat(body && typeof body === 'object' && !Array.isArray(body), 400, 'Objeto JSON inválido.');
        }
        const token = req.headers.authorization?.replace(/^Bearer /, '');
        const result = api({ method: req.method, path, body, token });
        return send(result.status, result.body);
      }
      if (req.method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path);
        const bytes = await readFile(resolve(root, 'public', file));
        res.writeHead(200, { 'Content-Type': type });
        return res.end(bytes);
      }
      send(404, { error: 'Recurso não encontrado.' });
    } catch (error) {
      if (!error.status) console.error(error.message);
      send(error.status || 500, { error: error.status ? error.message : 'Não foi possível concluir o pedido.' });
    }
  });
  return { server, store, close: () => new Promise((resolveClose, reject) => {
    server.close(error => { store.close(); error ? reject(error) : resolveClose(); });
    server.closeIdleConnections();
  }) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApplication({ databasePath: process.env.DATABASE_PATH || resolve(root, 'data/tribunal.sqlite') });
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  app.server.listen(port, host, () => console.log(`Tribunal dos Amigos: http://${host}:${app.server.address().port}`));
  app.server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.close().then(() => process.exit(0)));
}
