/**
 * Brings the photographs of capture.mjs into the app, one file per good (640 x 480): assets/art/store/<game>_<slot>_<value>.webp, and writes
 * src/features/games/shop/pictures.ts. They travel in packs, so their number does not count towards the 1000 files EAS allows. Never lay them together
 * on one sheet: an iPhone opens the whole sheet again for every tile that shows a piece of it, and that closed the app (docs/GAME-STORE.md). A counter with a
 * missing photograph keeps the ones it has.
 *
 *   node tools/store-pictures/photos.mjs      then  node tools/packs.mjs
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { GOODS } from './goods.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ONE = new URL('./out/', import.meta.url);
const OUT = new URL('../../assets/art/store/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const counters = new Map();
for (const g of GOODS) counters.set(`${g.game}_${g.slot}`, [...(counters.get(`${g.game}_${g.slot}`) ?? []), g]);
const fileOf = (g) => new URL(`${g.game}_${g.slot}_${g.value}.webp`, OUT);

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, goods] of counters) {
  const missing = goods.filter((g) => !existsSync(new URL(`${g.id}.webp`, ONE)));
  if (missing.length) { console.log(`${name}: kept, no photograph of ${missing.map((g) => g.value).join(', ')}`); continue; }
  for (const g of goods) {
    const url = await page.evaluate(async (src) => {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 480;
      const img = new Image();
      img.src = src;
      await img.decode();
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 0.84);
    }, `data:image/webp;base64,${readFileSync(new URL(`${g.id}.webp`, ONE)).toString('base64')}`);
    writeFileSync(fileOf(g), Buffer.from(url.split(',')[1], 'base64'));
  }
}
await browser.close();

const rows = [...counters].filter(([, goods]) => goods.every((g) => existsSync(fileOf(g))));
const wanted = new Set(rows.flatMap(([, goods]) => goods.map((g) => fileOf(g).pathname.split('/').pop())));
for (const f of readdirSync(OUT)) if (!wanted.has(f)) rmSync(new URL(f, OUT));
writeFileSync(
  new URL('../../src/features/games/shop/pictures.ts', import.meta.url),
  `/**
 * Which goods have a photograph, by counter (\`<game>_<slot>\`): assets/art/store/<game>_<slot>_<value>.webp, 640 x 480. They travel in packs
 * (tools/packs.mjs). Written by tools/store-pictures/photos.mjs: do not edit.
 */
export const PICTURES: Readonly<Record<string, readonly string[]>> = {
${rows.map(([name, goods]) => `  ${name}: [${goods.map((g) => `'${g.value}'`).join(', ')}],`).join('\n')}
};
`,
);
console.log(`${wanted.size} photographs of ${rows.length} counters`);
