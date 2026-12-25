#!/usr/bin/env node
// Minimalny serwer statyczny dla katalogu public/ (alternatywa dla Herda): npm start
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const PORT = +(process.env.PORT || process.argv[2] || 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon' };

http
  .createServer((req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    let file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT)) return res.writeHead(403).end();
    fs.stat(file, (err, st) => {
      if (!err && st.isDirectory()) file = path.join(file, 'index.html');
      fs.stat(file, (err2, st2) => {
        if (err2 || !st2.isFile()) return res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404');
        const ext = path.extname(file).toLowerCase();
        const isImg = file.includes(`${path.sep}data${path.sep}img${path.sep}`);
        const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': isImg ? 'public, max-age=604800, immutable' : 'no-cache' };
        const gzip = /\.(html|js|css|json|svg)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
        if (gzip) headers['Content-Encoding'] = 'gzip';
        res.writeHead(200, headers);
        const stream = fs.createReadStream(file);
        (gzip ? stream.pipe(zlib.createGzip()) : stream).pipe(res);
      });
    });
  })
  .listen(PORT, () => console.log(`Trójkino → http://localhost:${PORT}`));
