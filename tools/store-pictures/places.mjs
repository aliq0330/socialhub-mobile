/**
 * Takes the pictures of the places a game can be played in (src/features/games/mapPictures.ts) from the scenes themselves, without people and words over them:
 * assets/games/places/<game>_<map>.webp, 480 x 270.
 *
 *   EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <dir outside the repo>     then serve <dir> (every unknown path -> index.html)
 *   node tools/store-pictures/places.mjs http://127.0.0.1:8099 [dragon_kraken ...]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { photograph } from './camera.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [base, ...names] = process.argv.slice(2);
const OUT = new URL('../../assets/games/places/', import.meta.url);
mkdirSync(OUT, { recursive: true });

/** Name of the setting in Turkish (the page is opened in Turkish) and where the camera stands. */
const WAY = { pos: [5.2, 6.4, 7.5], at: [0, 1.2, -13], fov: 44 };
const ISLES = { pos: [0, 15, 30], at: [0, 1.5, 0], fov: 44 };
const PITCH = { pos: [0, 3.2, 17], at: [0, 3.0, -3], fov: 30 };
const COURT = { pos: [-4.6, 3.1, 12.6], at: [1.4, 1.0, -3.5], fov: 50 };
const TABLE = { pos: [0.0, 1.95, 2.15], at: [0, 0.95, -0.4], fov: 52 };
const SQUARE = { pos: [-9, 5, -8], at: [7, 11, 62], fov: 62 };
const PLACES = {
  dragon_dragon: ['Ejderha Geçidi', WAY], dragon_kraken: ['Kraken Koyu', WAY], dragon_clock: ['Saat Kulesi', { pos: [1.6, 4.6, 8.5], at: [-1.6, 2.6, -12], fov: 48 }], dragon_temple: ['Yılan Tapınağı', WAY],
  balloons_isles: ['Gökyüzü Adaları', ISLES], balloons_candy: ['Şeker Dünyası', ISLES], balloons_pirate: ['Korsan Filosu', ISLES], balloons_space: ['Uzay İstasyonu', ISLES],
  hideseek_school: ['Eski Okul', { pos: [1.2, 2.5, 9.6], at: [9, 1.0, 9], fov: 60 }], hideseek_museum: ['Gece Müzesi', { pos: [12.2, 2.3, 15.6], at: [18.5, 1.7, 10.8], fov: 60 }], hideseek_toyshop: ['Oyuncakçı', { pos: [12.4, 2.5, 15.3], at: [18.4, 1.5, 10.6], fov: 60 }],
  dodgeball_gym: ['Spor Salonu', COURT], dodgeball_beach: ['Kumsal', COURT], dodgeball_roof: ['Çatı', COURT], dodgeball_ice: ['Buz Pisti', COURT],
  starship_ship: ['Uzay Gemisi', { pos: [25, 13, 31], at: [25, 0, 22], fov: 46 }], starship_polar: ['Kutup İstasyonu', { pos: [25, 13, 31], at: [25, 0, 22], fov: 46 }], starship_submarine: ['Denizaltı', { pos: [25, 13, 31], at: [25, 0, 22], fov: 46 }],
  hockey_arcade: ['Neon Salon', TABLE], hockey_lake: ['Donmuş Göl', TABLE], hockey_orbit: ['Yörünge', TABLE], hockey_deep: ['Deniz Dibi', TABLE],
  giantball_street: ['Neon Sokak', SQUARE], giantball_winter: ['Kış Meydanı', SQUARE], giantball_harbor: ['Liman', SQUARE], giantball_moon: ['Ay Üssü', SQUARE],
  headball_street: ['Mahalle Sahası', PITCH], headball_roof: ['Çatı Katı', PITCH], headball_winter: ['Kar Gecesi', PITCH], headball_stadium: ['Stadyum', PITCH],
};

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const small = await browser.newPage();
async function take(id) {
  const [name, shot] = PLACES[id];
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, locale: 'tr-TR' });
  const page = await context.newPage();
  try {
    await page.goto(base, { timeout: 60000 });
    await page.getByText('Hesapsız gez').click({ timeout: 60000 });
    await page.waitForTimeout(2000);
    await page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, `/games/solo/${id.split('_')[0]}`);
    const start = page.getByRole('button', { name: /^(Başla|Oyna|Maçı başlat)/ }).last();
    await start.waitFor({ timeout: 30000 });
    await page.getByText(name, { exact: true }).last().click({ timeout: 30000 });
    await start.click({ timeout: 30000 });
    await page.waitForFunction(() => globalThis.__drawn?.scenes.size && !document.body.innerText.includes('Sahne hazırlanıyor'), null, { timeout: 90000 });
    await page.waitForTimeout(9000);
    const url = await page.evaluate(photograph, shot);
    const out = await small.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 270;
      c.getContext('2d').drawImage(img, 0, 60, 640, 360, 0, 0, 480, 270);
      return c.toDataURL('image/webp', 0.82);
    }, url);
    writeFileSync(new URL(`${id}.webp`, OUT), Buffer.from(out.split(',')[1], 'base64'));
  } catch (e) {
    console.log(id, String(e).split('\n')[0].slice(0, 160));
    process.exitCode = 1;
  } finally { await context.close(); }
}
const list = Object.keys(PLACES).filter((id) => names.length === 0 || names.includes(id));
await Promise.all([0, 1].map(async () => { for (let id = list.shift(); id; id = list.shift()) await take(id); }));
await browser.close();
