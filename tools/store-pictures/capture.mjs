/**
 * Photographs the goods of the game stores in the games' own 3D scenes (docs/GAME-STORE.md): every item is put on in the fitting room and the
 * scene is drawn once more by a camera of its own (shots.mjs). Writes tools/store-pictures/out/<item>.webp
 * (640 x 480, not in the repository); photos.mjs then brings them into the app.
 *
 *   EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <dir outside the repo>     then serve <dir> (every unknown path -> index.html)
 *   node tools/store-pictures/capture.mjs http://127.0.0.1:8099 [--force] [chess chess_board chess_board_royal ...]
 *
 * Without names it takes what is missing. Needs Playwright with Chromium. Nothing of this is part of the app.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { photograph } from './camera.mjs';
import { GOODS } from './goods.mjs';
import { SHOTS } from './shots.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [base, ...rest] = process.argv.slice(2);
const force = rest.includes('--force');
const names = rest.filter((x) => !x.startsWith('--'));
const OUT = new URL('./out/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const list = GOODS.filter((g) => !SHOTS[`${g.game}_${g.slot}`].by && (names.length === 0 || names.some((n) => g.id === n || g.id.startsWith(`${n}_`) || `${g.game}_${g.slot}` === n)) && (force || !existsSync(new URL(`${g.id}.webp`, OUT))));
console.log(`${list.length} pictures`);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function take({ game, slot, id }) {
  const shot = SHOTS[`${game}_${slot}`];
  // No movement (the stand does not turn) and the same luck every time: the same hole, the same seats.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR', reducedMotion: shot.moving ? 'no-preference' : 'reduce' });
  await context.addInitScript(() => { let a = 7; Math.random = () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; });
  // Without a session it browses as a guest; cars and paints are not on a guest's shelf: STORE_SESSION is a saved local session ({"<storage key>": "<value>"}) of a test account.
  if (process.env.STORE_SESSION) await context.addInitScript((all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, JSON.parse(process.env.STORE_SESSION));
  const page = await context.newPage();
  try {
    const path = `/games/shop/${game}/try?item=${id}`;
    if (process.env.STORE_SESSION) await page.goto(base + path, { timeout: 60000 });
    else {
      await page.goto(base, { timeout: 60000 });
      await page.getByText('Hesapsız gez').click({ timeout: 30000 });
      await page.waitForTimeout(3000);
      await page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, path);
    }
    await page.waitForFunction(() => globalThis.__drawn?.scenes.size, null, { timeout: 60000 });
    await page.waitForTimeout((shot.tap ? 9 : shot.wait ?? 14) * 1000);
    if (shot.tap) { await page.getByRole('button', { name: shot.tap }).first().click({ timeout: 25000 }); await page.waitForTimeout(shot.wait * 1500); }
    for (const [x, y] of shot.clicks ?? []) { await page.mouse.click(x, y); await page.waitForTimeout(2600); }
    if (shot.drag) {
      await page.mouse.move(200, 300);
      await page.mouse.down();
      for (let i = 0; i < 8; i += 1) { await page.mouse.move(200 + i * 4, 300 + i * 3); await page.waitForTimeout(120); }
      await page.mouse.up();
      await page.waitForTimeout(1500);
    }
    if (shot.beat) await page.waitForFunction(([every, from, to]) => { const s = Date.now() % every; return s >= from && s < to; }, shot.beat, { timeout: 30000 });
    const url = await page.evaluate(photograph, { ...shot, tap: undefined });
    writeFileSync(new URL(`${id}.webp`, OUT), Buffer.from(url.split(',')[1], 'base64'));
  } catch (e) {
    console.log(id, String(e).split('\n')[0].slice(0, 160));
  } finally { await context.close(); }
}
const queue = [...list];
await Promise.all(Array.from({ length: Number(process.env.PAGES ?? 4) }, async () => { for (let x = queue.shift(); x; x = queue.shift()) await take(x); }));
await browser.close();
