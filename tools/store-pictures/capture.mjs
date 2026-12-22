/**
 * Photographs the goods of the game stores in the games' own 3D scenes (docs/GAME-STORE.md): every item is put on in the fitting room and the
 * scene is drawn once more by a camera of its own (shots.mjs). Writes assets/art/store/<item>.webp (640 x 480).
 *
 *   EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <dir outside the repo>     then serve <dir> (every unknown path -> index.html)
 *   node tools/store-pictures/capture.mjs http://127.0.0.1:8099 [--force] [chess chess_board chess_board_royal ...]
 *
 * Without names it takes what is missing. Needs Playwright with Chromium. Nothing of this is part of the app.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { SHOPS } from '../../src/features/games/shop/catalog.ts';
import { REWARD_ITEMS } from '../../src/features/rewards/engine/rewards.ts';
import { VEHICLES } from '../../src/features/games/games/racing/engine/vehicles.ts';
import { photograph } from './camera.mjs';
import { SHOTS } from './shots.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [base, ...rest] = process.argv.slice(2);
const force = rest.includes('--force');
const names = rest.filter((x) => !x.startsWith('--'));
const OUT = new URL('../../assets/art/store/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const goods = Object.entries(SHOPS).flatMap(([game, shop]) => shop.slots.flatMap((s) => Object.keys(s.items).map((v) => ({ game, slot: s.slot, id: `${game}_${s.slot}_${v}` }))));
goods.push(...VEHICLES.map((v) => ({ game: 'racing', slot: 'vehicle', id: `racing_car_${v.id}` })), ...REWARD_ITEMS.filter((i) => i.kind === 'racing_paint').map((i) => ({ game: 'racing', slot: 'paint', id: i.id })));
const list = goods.filter((g) => SHOTS[`${g.game}_${g.slot}`] && (names.length === 0 || names.some((n) => g.id === n || g.id.startsWith(`${n}_`) || `${g.game}_${g.slot}` === n)) && (force || !existsSync(new URL(`${g.id}.webp`, OUT))));
console.log(`${list.length} pictures`);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function take({ game, slot, id }) {
  const shot = SHOTS[`${game}_${slot}`];
  // No movement (the stand does not turn) and the same luck every time: the same hole, the same seats.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR', reducedMotion: 'reduce' });
  await context.addInitScript(() => { let a = 7; Math.random = () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; });
  const page = await context.newPage();
  try {
    await page.goto(`${base}/games/shop/${game}/try?item=${id}`, { timeout: 60000 });
    await page.waitForFunction(() => globalThis.__drawn?.scenes.size, null, { timeout: 60000 });
    await page.waitForTimeout(9000);
    if (shot.tap) { await page.getByRole('button', { name: shot.tap }).first().click({ timeout: 25000 }); await page.waitForTimeout(shot.wait * 1500); }
    if (shot.drag) {
      await page.mouse.move(200, 300);
      await page.mouse.down();
      for (let i = 0; i < 8; i += 1) { await page.mouse.move(200 + i * 4, 300 + i * 3); await page.waitForTimeout(120); }
      await page.mouse.up();
      await page.waitForTimeout(1500);
    }
    const url = await page.evaluate(photograph, { ...shot, tap: undefined });
    writeFileSync(new URL(`${id}.webp`, OUT), Buffer.from(url.split(',')[1], 'base64'));
  } catch (e) {
    console.log(id, String(e).split('\n')[0].slice(0, 160));
  } finally { await context.close(); }
}
const queue = [...list];
await Promise.all(Array.from({ length: 6 }, async () => { for (let x = queue.shift(); x; x = queue.shift()) await take(x); }));
await browser.close();
