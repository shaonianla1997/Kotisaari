import http from 'node:http';
import path from 'node:path';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.jpg':'image/jpeg', '.png':'image/png', '.glb':'model/gltf-binary', '.wasm':'application/wasm' };
const port = Number(process.env.PORT || 4173);
http.createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (url === '/assets/island.glb') {
      res.writeHead(301, { Location: '/assets/Kotisaari_Land.glb' }).end();
      return;
    }
    let file;
    if (url === '/' || url === '/index.html') file = path.join(root, 'index.html');
    else if (url === '/style.css' || ['/src/', '/assets/', '/node_modules/three/'].some(p => url.startsWith(p))) {
      file = path.resolve(root, '.' + url);
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    } else { res.writeHead(404).end(); return; }
    const info = await stat(file);
    if (!info.isFile()) { res.writeHead(404).end(); return; }
    const etag = '"' + info.size + '-' + Math.round(info.mtimeMs) + '"';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304).end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Content-Length': info.size, ETag: etag, 'Cache-Control':'no-cache', 'X-Content-Type-Options':'nosniff' });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { res.writeHead(404).end(); }
}).listen(port, '127.0.0.1', () => console.log('Kotisaari · http://127.0.0.1:' + port));
