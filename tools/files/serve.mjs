/**
 * The file server on this computer, for work on garments that are not deployed yet and for tools that open a web build:
 *   node tools/files/serve.mjs [port]      then start or build the app with EXPO_PUBLIC_FILES_URL=http://127.0.0.1:8790
 */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TYPES = { '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png' };

export async function serveFiles(port = 8790) {
  const { ONLINE_FILES } = await import('../../src/core/online/files.ts');
  const at = new Map(Object.entries(ONLINE_FILES).map(([name, [hash]]) => [`/f/${hash}${path.extname(name)}`, name]));
  const server = http.createServer((q, a) => {
    const name = at.get(q.url ?? '');
    if (!name) return a.writeHead(404, { 'access-control-allow-origin': '*' }).end();
    const b = readFileSync(path.join(ROOT, 'assets/avatars', name));
    return a.writeHead(200, { 'content-type': TYPES[path.extname(name)], 'content-length': b.length, 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=31536000, immutable' }).end(q.method === 'HEAD' ? undefined : b);
  });
  await new Promise((ok, no) => server.once('error', no).listen(port, ok));
  return server;
}

if (process.argv[1] === import.meta.filename) {
  const port = Number(process.argv[2] ?? 8790);
  await serveFiles(port);
  console.log(`files on http://127.0.0.1:${port}`);
}
