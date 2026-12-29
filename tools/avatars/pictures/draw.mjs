// Draws a list of avatar pictures as WebP files with the app's own avatar engine, in headless Chromium (needs Playwright). The lists:
// make.mjs (the creator's cards) and tools/demo/portraits.mjs (the demo accounts).
import { build } from 'esbuild';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const here = import.meta.dirname;
const root = path.join(here, '..', '..', '..');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png' };
/**
 * Draws every job (one with `bones: true` writes the pose of the skeleton as JSON instead) ({ name, config, clip, ... }: `Picture` in page.ts) into `out`; answers how many failed.
 * `trial`: garments that are not registered yet, { id: { mesh, base, normal, alpha? } } with the paths of the files on the disk.
 */
export async function drawPictures(queue, out, trial = {}) {
  const { open, close } = await studio('page.ts', trial);
  mkdirSync(out, { recursive: true });
  let failed = 0;
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      const page = await open();
      for (let j = queue.shift(); j; j = queue.shift()) {
        try {
          if (j.bones) {
            writeFileSync(path.join(out, `${j.name}.json`), await page.evaluate((p) => window.bones(p), j));
            continue;
          }
          const data = await page.evaluate((p) => window.draw(p), j);
          if (!data.startsWith('data:image/webp')) throw new Error('this browser cannot write WebP');
          writeFileSync(path.join(out, `${j.name}.webp`), Buffer.from(data.split(',')[1], 'base64'));
        } catch (e) {
          failed += 1;
          console.error(j.name, String(e));
        }
      }
    }),
  );
  await close();
  return failed;
}

/** A browser with the app's own avatar engine in it: `open` gives a page that runs `entry` (a file beside this one). */
export async function studio(entry, trial = {}) {
  const tried = [];
  const at = (f) => `/trial/${tried.push(f) - 1}`;
  const files = Object.fromEntries(Object.entries(trial).map(([id, t]) => [id, Object.fromEntries(Object.entries(t).map(([k, f]) => [k, at(f)]))]));
  const bundle = await build({
    entryPoints: [path.join(here, entry)],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    tsconfigRaw: '{}',
    define: { TRIAL: JSON.stringify(files) },
    alias: { '@': path.join(root, 'src') },
    plugins: [
      {
        name: 'app-assets',
        setup(b) {
          b.onResolve({ filter: /^\.\/files$/ }, () => ({ path: path.join(here, 'files.ts') }));
          // the phone's memory warnings: nothing to do in a browser that draws a few pictures
          b.onResolve({ filter: /^@\/core\/gl$/ }, () => ({ path: 'gl', namespace: 'phone' }));
          b.onLoad({ filter: /.*/, namespace: 'phone' }, () => ({ contents: 'export const onShortMemory = () => {};' }));
          b.onResolve({ filter: /\.(glb|jpg|png)$/ }, (a) => ({ path: path.join(a.resolveDir, a.path), namespace: 'asset' }));
          b.onLoad({ filter: /.*/, namespace: 'asset' }, (a) => ({ contents: `module.exports = ${JSON.stringify(`/${path.relative(root, a.path)}`)}` }));
        },
      },
    ],
  });
  const server = http.createServer((q, a) => {
    const url = decodeURIComponent(q.url.split('?')[0]);
    if (url === '/') return a.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><script src="/page.js"></script>');
    if (url === '/page.js') return a.writeHead(200, { 'content-type': 'text/javascript' }).end(bundle.outputFiles[0].text);
    const own = url.startsWith('/trial/') ? tried[Number(url.slice(7))] : undefined;
    const f = own ?? path.join(root, url);
    if ((!own && !f.startsWith(path.join(root, 'assets'))) || !existsSync(f)) return a.writeHead(404).end();
    a.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
    return createReadStream(f).pipe(a);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));

  const { chromium } = createRequire('/')('playwright');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  return {
    async open() {
      const page = await browser.newPage();
      page.on('pageerror', (e) => console.error(String(e)));
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      return page;
    },
    async close() {
      await browser.close();
      server.close();
    },
  };
}
