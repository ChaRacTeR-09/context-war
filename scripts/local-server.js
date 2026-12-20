// Local dev server: same handler as Vercel, plus the static page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from '../api/context-war.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const port = process.env.PORT || 3000;
http.createServer((req, res) => {
  if (req.url.startsWith('/api/context-war')) return handler(req, res);
  const file = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('Content-Type', file.endsWith('.html') ? 'text/html' : 'application/json');
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}`));
