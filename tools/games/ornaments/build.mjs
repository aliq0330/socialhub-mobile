/** Inlays of the board games (our own drawings): white on black, used as cover of a metal layer. NODE_PATH=$(npm root -g) node tools/games/ornaments/build.mjs */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = path.resolve(import.meta.dirname, '../../../assets/games/ornaments');
const turn = (n, body, cx = 256, cy = 256, off = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i + off} ${cx} ${cy})">${body}</g>`).join('');
/** A tulip standing on (0,0), 100 high. */
const tulip = (x, y, s, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0C-26 -8 -34 -34 -26 -58C-22 -74 -30 -88 -34 -100C-20 -94 -11 -82 -8 -66C-6 -82 -4 -92 0 -104C4 -92 6 -82 8 -66C11 -82 20 -94 34 -100C30 -88 22 -74 26 -58C34 -34 26 -8 0 0Z"/><path d="M0 -14C-9 -28 -9 -44 0 -58C9 -44 9 -28 0 -14Z" fill="black"/></g>`;
const leaf = (x, y, s, a) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0C-16 -18 -16 -46 4 -70C14 -44 14 -18 0 0Z"/></g>`;
const daisy = (x, y, r) => turn(8, `<ellipse cx="${x}" cy="${y - r * 0.62}" rx="${r * 0.2}" ry="${r * 0.36}"/>`, x, y) + `<circle cx="${x}" cy="${y}" r="${r * 0.2}"/>`;

const DRAWINGS = {
  // On top of a draughtsman.
  rosette: [512, 512, `<circle cx="256" cy="256" r="238" fill="none" stroke="white" stroke-width="7"/>${turn(8, tulip(256, 196, 1.15))}${turn(8, `<path d="M256 130L264 96L256 62L248 96Z"/>`, 256, 256, 22.5)}<circle cx="256" cy="256" r="46"/><circle cx="256" cy="256" r="34" fill="black"/>${turn(8, '<ellipse cx="256" cy="238" rx="6" ry="13"/>')}<circle cx="256" cy="256" r="5"/>`],
  // Sixteen-pointed star for the other side.
  star: [512, 512, `<circle cx="256" cy="256" r="238" fill="none" stroke="white" stroke-width="7"/>${turn(8, '<path d="M256 40L286 184H226Z"/>')}${turn(8, '<path d="M256 96L272 190H240Z"/>', 256, 256, 22.5)}<circle cx="256" cy="256" r="78"/><circle cx="256" cy="256" r="66" fill="black"/>${turn(6, '<ellipse cx="256" cy="222" rx="11" ry="27"/>')}`],
  // A border that repeats every 512: tulips and daisies on a winding stem.
  border: [1024, 256, [0, 512].map((x) => `<g transform="translate(${x} 0)"><path d="M0 128C64 40 192 40 256 128S448 216 512 128" fill="none" stroke="white" stroke-width="8"/>${tulip(128, 168, 0.98)}${tulip(384, 88, 0.98, 180)}${daisy(256, 128, 34)}${daisy(0, 128, 34)}${daisy(512, 128, 34)}${leaf(196, 92, 0.72, 70)}${leaf(60, 92, 0.72, -70)}${leaf(452, 164, 0.72, 110)}${leaf(316, 164, 0.72, -110)}</g>`).join('') + '<rect x="0" y="10" width="1024" height="6"/><rect x="0" y="240" width="1024" height="6"/>'],
  // A corner piece.
  corner: [512, 512, `<rect x="14" y="14" width="484" height="484" rx="26" fill="none" stroke="white" stroke-width="12"/>${turn(4, tulip(256, 214, 1.5), 256, 256, 45)}${turn(4, tulip(256, 200, 1.05))}<circle cx="256" cy="256" r="40"/><circle cx="256" cy="256" r="28" fill="black"/><circle cx="256" cy="256" r="12"/>`],
  // 0..48 on a round plate: red = the plate, green = the number (Mangala).
  counts: [896, 896, Array.from({ length: 49 }, (_, n) => `<g transform="translate(${(n % 7) * 128 + 64} ${Math.floor(n / 7) * 128 + 64})"><circle r="56" fill="#c80000"/><text y="27" text-anchor="middle" font-family="Digits" font-size="78" fill="#ffff00">${n}</text></g>`).join('')],
};
const FONT = readFileSync(path.resolve(import.meta.dirname, '../../../assets/fonts/games/Marmelad_400Regular.ttf')).toString('base64');
const browser = await chromium.launch();
for (const [name, [w, h, body]] of Object.entries(DRAWINGS)) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<style>@font-face{font-family:Digits;src:url(data:font/ttf;base64,${FONT})}</style><body style="margin:0;background:#000"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="white">${body}</svg>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  await page.close();
}
await browser.close();
