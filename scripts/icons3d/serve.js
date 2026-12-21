// The icon studio: node scripts/icons3d/serve.js, open http://localhost:5181 and run show() to look, bake() to save.
// It serves the models with the book's own three.js and saves the finished pictures in src/icons3d.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), OUT = path.join(ROOT, 'src', 'icons3d');
const PAGE = `<!DOCTYPE html><meta charset="utf-8"><title>Icon studio</title><style>body{margin:0;background:#3a3f48;color:#fff;font:11px Segoe UI}#g{display:flex;flex-wrap:wrap;gap:4px;padding:6px;text-align:center}</style><div id="g"></div><script type="module" src="/icons.js"></script>`;
http.createServer((q, s) => {
  const u = new URL(q.url, 'http://x').pathname;
  if (q.method === 'POST') {
    const n = path.basename(u); if (!/^[a-z0-9-]+\.webp$/.test(n)) { s.statusCode = 400; return s.end(); }
    const b = []; q.on('data', (d) => b.push(d)); q.on('end', () => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, n), Buffer.concat(b)); s.end('ok'); }); return;
  }
  s.setHeader('Cache-Control', 'no-store');
  if (u === '/') { s.setHeader('Content-Type', 'text/html'); return s.end(PAGE); }
  const f = /^\/(icons|studio)\.js$/.test(u) ? path.join(__dirname, u.slice(1)) : u.startsWith('/three/') ? path.join(ROOT, 'src', 'vendor', 'three', path.basename(u)) : null;
  if (!f || !fs.existsSync(f)) { s.statusCode = 404; return s.end(); }
  s.setHeader('Content-Type', 'text/javascript'); fs.createReadStream(f).pipe(s);
}).listen(5181, '127.0.0.1');
