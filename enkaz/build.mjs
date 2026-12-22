// Builds ENKAZ into enkaz/dist (or --out <folder>): one script, one style sheet, the files of assets/. `--serve` builds and serves it on port 8791.
import { build } from 'esbuild';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const here = import.meta.dirname, arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const out = path.resolve(arg('--out') ?? path.join(here, 'dist'));
fs.mkdirSync(out, { recursive: true });
await build({ entryPoints: [path.join(here, 'src/main.ts')], bundle: true, format: 'esm', target: 'es2022', minify: !process.argv.includes('--dev'), outfile: path.join(out, 'game.js'), legalComments: 'none', logLevel: 'warning', tsconfig: path.join(here, 'tsconfig.json'), plugins: [{ name: 'one-three', setup(b) { b.onResolve({ filter: /^three(\/(webgpu|tsl))?$/ }, (a) => ({ path: path.join(here, 'node_modules/three/build', a.path === 'three/tsl' ? 'three.tsl.js' : 'three.webgpu.js') })); } }], banner: { js: '/* ENKAZ. Contains three.js, MIT License, Copyright (c) 2010-2026 three.js authors: https://github.com/mrdoob/three.js/blob/dev/LICENSE */' } });
fs.copyFileSync(path.join(here, 'index.html'), path.join(out, 'index.html')); fs.copyFileSync(path.join(here, 'src/ui/style.css'), path.join(out, 'style.css')); fs.cpSync(path.join(here, 'assets'), path.join(out, 'assets'), { recursive: true });
fs.copyFileSync(path.join(here, 'THIRD_PARTY.md'), path.join(out, 'credits.txt'));
console.log('built', out, Math.round(fs.statSync(path.join(out, 'game.js')).size / 1024), 'KB of script');
if (process.argv.includes('--serve')) { const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream' }; http.createServer((q, r) => { const p = path.join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!p.startsWith(out) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(p)] ?? 'text/plain', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(r); }).listen(8791, () => console.log('http://localhost:8791/')); }
