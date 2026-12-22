/**
 * Puts the photographs of capture.mjs together, one sheet per counter (two columns of 640 x 480): assets/art/store/<game>_<slot>.webp, and writes
 * src/features/games/shop/pictures.ts. One file per good would push an update over the 1000 files EAS allows. A counter with a missing photograph
 * keeps the sheet it has.
 *
 *   node tools/store-pictures/sheets.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { GOODS } from './goods.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ONE = new URL('./out/', import.meta.url);
const OUT = new URL('../../assets/art/store/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const sheets = new Map();
for (const g of GOODS) sheets.set(`${g.game}_${g.slot}`, [...(sheets.get(`${g.game}_${g.slot}`) ?? []), g]);

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, goods] of sheets) {
  const missing = goods.filter((g) => !existsSync(new URL(`${g.id}.webp`, ONE)));
  if (missing.length) { console.log(`${name}: kept, no photograph of ${missing.map((g) => g.value).join(', ')}`); continue; }
  const pictures = goods.map((g) => `data:image/webp;base64,${readFileSync(new URL(`${g.id}.webp`, ONE)).toString('base64')}`);
  const url = await page.evaluate(async (list) => {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = Math.ceil(list.length / 2) * 480;
    const g = c.getContext('2d');
    for (const [i, src] of list.entries()) {
      const img = new Image();
      img.src = src;
      await img.decode();
      g.drawImage(img, (i % 2) * 640, Math.floor(i / 2) * 480);
    }
    return c.toDataURL('image/webp', 0.84);
  }, pictures);
  writeFileSync(new URL(`${name}.webp`, OUT), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();

const rows = [...sheets].filter(([name]) => existsSync(new URL(`${name}.webp`, OUT)));
writeFileSync(
  new URL('../../src/features/games/shop/pictures.ts', import.meta.url),
  `import type { ImageSourcePropType } from 'react-native';

/** One sheet of photographs per counter: two columns, 4:3 each, in the order of \`values\`. Written by tools/store-pictures/sheets.mjs: do not edit. */
export const PICTURES: Readonly<Record<string, { sheet: ImageSourcePropType; values: readonly string[] }>> = {
${rows.map(([name, goods]) => `  ${name}: { sheet: require('../../../../assets/art/store/${name}.webp') as ImageSourcePropType, values: [${goods.map((g) => `'${g.value}'`).join(', ')}] },`).join('\n')}
};
`,
);
console.log(`${rows.length} sheets`);
