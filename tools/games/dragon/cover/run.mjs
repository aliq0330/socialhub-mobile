// Usage: node tools/games/dragon/cover/run.mjs -> assets/art/covers/dragon.webp (needs a Playwright browser and python3 with Pillow)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const { chromium } = createRequire(import.meta.url)('playwright');
const out = mkdtempSync(join(tmpdir(), 'cover-'));
// what the phone would bring along: bundled files by their address, everything else empty
const stubs = {
  'expo-asset': 'export const Asset = { fromModule: (u) => ({ uri: u.default ?? u, localUri: null, width: 1024, height: 1024, downloadAsync: async () => {} }) };',
  '@/core/packs': 'export const GAME_PACKS = {}; export const packedBytes = null, packedPicture = null;',
  'react-native': "export const Platform = { OS: 'web' };",
  'expo-file-system': 'export class File {} export class Directory {} export const Paths = {}, FileMode = {};',
};
await build({
  entryPoints: [join(here, 'cover.ts')], bundle: true, format: 'iife', outdir: out, assetNames: '[name]-[hash]', publicPath: '.', alias: { '@': join(root, 'src') }, resolveExtensions: ['.web.ts', '.ts', '.tsx', '.js', '.mjs', '.json'],
  loader: { '.glb': 'file', '.jpg': 'file', '.png': 'file', '.webp': 'file', '.bin': 'file' }, define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false', 'process.env': '{}' }, nodePaths: [join(root, 'node_modules')], logLevel: 'error',
  plugins: [{ name: 'stubs', setup(b) { b.onResolve({ filter: /^(expo-asset|react-native|expo-file-system|@\/core\/packs)$/ }, (a) => ({ path: a.path, namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: stubs[a.path] })); } }],
});
const server = createServer((q, s) => {
  if (q.url === '/') { s.setHeader('content-type', 'text/html'); s.end('<body style="margin:0"><script src="cover.js"></script>'); return; }
  try { s.end(readFileSync(join(out, q.url.split('?')[0]))); } catch { s.statusCode = 404; s.end(); }
}).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => /done|err/.test(document.title), null, { timeout: 90000 });
const png = join(out, 'cover.png');
writeFileSync(png, Buffer.from((await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))).split(',')[1], 'base64'));
if ((await page.title()) !== 'done') throw new Error(await page.title());
await browser.close();
server.close();
execFileSync('python3', ['-c', `
import sys
from PIL import Image
a = Image.open(sys.argv[1]).convert('RGBA'); a = a.crop(a.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()); a.thumbnail((500, 500), Image.LANCZOS)
o = Image.new('RGBA', (512, 512)); o.paste(a, ((512 - a.width) // 2, (512 - a.height) // 2)); o.save(sys.argv[2], quality=58, method=6)`, png, join(root, 'assets/art/covers/dragon.webp')]);
console.log(`assets/art/covers/dragon.webp`);
