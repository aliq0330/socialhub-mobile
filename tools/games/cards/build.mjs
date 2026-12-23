/**
 * Pictures of the 3D playing cards (src/features/games/kit/cards3d): one sheet per face look and one with every back, drawn from the very SVG
 * the flat cards use (kit/cards/CardFace.tsx). 9 x 6 cells of 220 x 312: card 0..51, 52 the joker. Backs: 4 across, in the order of BACKS.
 *
 *   node tools/games/cards/build.mjs [face ...]       (writes assets/games/cards/)
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { build } = createRequire(new URL('../../../package.json', import.meta.url))('esbuild');
const root = new URL('../../../', import.meta.url).pathname;
const dir = mkdtempSync(path.join(tmpdir(), 'cards-'));
const [W, H, COLS] = [220, 312, 9];

writeFileSync(path.join(dir, 'svg.js'), `import { createElement as h } from 'react';
const el = (tag) => (p) => h(tag, p);
export default el('svg'); export const Path = el('path'), G = el('g'), Circle = el('circle'), Ellipse = el('ellipse'), Rect = el('rect'), Line = el('line'), Defs = el('defs'), ClipPath = el('clipPath'), Text = el('text');`);
writeFileSync(path.join(dir, 'entry.jsx'), `import { createElement as h } from 'react'; import { renderToStaticMarkup as r } from 'react-dom/server';
import { CardBack, CardFace } from '${root}src/features/games/kit/cards/CardFace.tsx'; import { BACKS, FACES } from '${root}src/features/games/kit/cards/styles.ts';
export const faces = Object.fromEntries(Object.keys(FACES).map((k) => [k, { paper: FACES[k].paper, cards: Array.from({ length: 53 }, (_, i) => r(h(CardFace, { card: i, width: ${W}, style: k }))) }]));
export const backs = Object.keys(BACKS).map((k) => r(h(CardBack, { width: ${W}, back: k })));`);
await build({ entryPoints: [path.join(dir, 'entry.jsx')], outfile: path.join(dir, 'out.cjs'), bundle: true, format: 'cjs', platform: 'node', jsx: 'automatic', nodePaths: [path.join(root, 'node_modules')], alias: { 'react-native-svg': path.join(dir, 'svg.js') } });
const { faces, backs } = require(path.join(dir, 'out.cjs'));
const font = readFileSync(path.join(root, 'node_modules/@expo-google-fonts/sora/800ExtraBold/Sora_800ExtraBold.ttf')).toString('base64');

const browser = await chromium.launch();
const page = await browser.newPage();
async function sheet(name, cells, cols, paper) {
  const rows = Math.ceil(cells.length / cols);
  await page.setViewportSize({ width: cols * W, height: rows * H });
  // Ids of clip paths repeat from card to card: every cell gets its own.
  const html = cells.map((s, i) => `<div style="position:absolute;left:${(i % cols) * W}px;top:${Math.floor(i / cols) * H}px;width:${W}px;height:${H}px;overflow:hidden">${s.replace(/id="([^"]+)"/g, `id="$1_${i}"`).replace(/url\(#([^)]+)\)/g, `url(#$1_${i})`)}</div>`).join('');
  await page.setContent(`<style>@font-face{font-family:F;src:url(data:font/ttf;base64,${font})}body{margin:0;background:${paper}}text{font-family:F}text[font-size="21"]{font-size:18.5px}text[font-size="27"]{font-size:24px}svg{display:block}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  const png = path.join(dir, `${name}.png`);
  await page.screenshot({ path: png });
  execFileSync('python3', ['-c', 'import sys; sys.path[:0]=[p for p in sys.argv[3:]]\nfrom PIL import Image\nImage.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=80,subsampling=0,optimize=True,progressive=False)', png, path.join(root, `assets/games/cards/${name}.jpg`), ...(process.env.PYTHONPATH ?? '').split(':').filter(Boolean)]);
}
mkdirSync(path.join(root, 'assets/games/cards'), { recursive: true });
const only = process.argv.slice(2);
for (const [k, f] of Object.entries(faces)) if (only.length === 0 || only.includes(k)) await sheet(`face_${k}`, f.cards, COLS, f.paper);
if (only.length === 0 || only.includes('backs')) await sheet('backs', backs, 4, '#FFFDF6');
await browser.close();
