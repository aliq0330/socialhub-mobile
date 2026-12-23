/**
 * Photographs of Rüzgâr Kuryeleri from its own scenes: the cards of the courses and the couriers (assets/art/subway), the cover of the game and the
 * goods of its store (tools/store-pictures/out, put together by tools/store-pictures/sheets.mjs).
 *
 *   node tools/subway/pictures/take.mjs [name ...]        needs Playwright with Chromium; nothing of this is part of the app
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { build } from 'esbuild';

import { JETS, SUITS } from '../../../src/features/games/games/subway/skins.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../../../', import.meta.url);
const card = { width: 396, height: 276 };
const face = { width: 216, height: 234, pos: [0.62, 1.55, 2.5], at: [0.02, 1.36, 0], fov: 25 };
const good = { width: 640, height: 480, course: 'canyon', rider: 'meltem', s: 268 };
export const STILLS = {
  course_reef: { ...card, course: 'reef', rider: 'meltem', s: 420, pos: [3.2, 3.4, -7.4], at: [-0.6, 1.2, 9], fov: 58 },
  course_canyon: { ...card, course: 'canyon', rider: 'poyraz', s: 300, pos: [3.2, 3.4, -7.4], at: [-0.6, 1.2, 9], fov: 58 },
  course_bosphorus: { ...card, course: 'bosphorus', rider: 'lodos', s: 420, pos: [3.2, 3.4, -7.4], at: [-0.6, 1.2, 9], fov: 58 },
  course_glacier: { ...card, course: 'glacier', rider: 'karayel', s: 520, pos: [3.2, 3.4, -7.4], at: [-0.6, 1.2, 9], fov: 58 },
  course_volcano: { ...card, course: 'volcano', rider: 'imbat', s: 300, pos: [3.2, 3.4, -7.4], at: [-0.6, 1.2, 9], fov: 58 },
  rider_meltem: { ...face, course: 'reef', rider: 'meltem', s: 200 },
  rider_poyraz: { ...face, course: 'glacier', rider: 'poyraz', s: 200, pos: [0.36, 1.6, 2.75], at: [-0.2, 1.4, 0], fov: 26 },
  rider_lodos: { ...face, course: 'canyon', rider: 'lodos', s: 200 },
  rider_karayel: { ...face, course: 'bosphorus', rider: 'karayel', s: 200 },
  rider_imbat: { ...face, course: 'canyon', rider: 'imbat', s: 200 },
  cover: { width: 520, height: 520, course: 'canyon', rider: 'meltem', s: 300, pos: [1.6, 1.15, 3.5], at: [-0.1, 1.02, 0], fov: 44 },
  ...Object.fromEntries(Object.keys(SUITS).filter((v) => v !== 'lark').map((v) => [`subway_suit_${v}`, { ...good, suit: v, pos: [0.9, 1.7, 2.9], at: [0, 1.08, 0], fov: 38 }])),
  ...Object.fromEntries(Object.keys(JETS).filter((v) => v !== 'aqua').map((v) => [`subway_jet_${v}`, { ...good, jet: v, pos: [-1.9, 1.5, -4.4], at: [0.1, 0.7, 0.4], fov: 40 }])),
};
const place = (name) => (name === 'cover' ? 'assets/art/covers/subway.webp' : name.startsWith('subway_') ? `tools/store-pictures/out/${name}.webp` : `assets/art/subway/${name}.webp`);

const names = process.argv.slice(2);
const list = Object.keys(STILLS).filter((n) => !names.length || names.some((x) => n.startsWith(x)));
const js = (await build({ entryPoints: [new URL('./page.ts', import.meta.url).pathname], bundle: true, format: 'iife', write: false, alias: { three: new URL('node_modules/three', ROOT).pathname } })).outputFiles[0].text;
for (const d of ['assets/art/subway/', 'tools/store-pictures/out/']) mkdirSync(new URL(d, ROOT), { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function work() {
  const page = await browser.newPage();
  await page.setContent('<body></body>');
  await page.addScriptTag({ content: js });
  for (let name = list.shift(); name; name = list.shift()) {
    const url = await page.evaluate((o) => window.take(o), STILLS[name]);
    writeFileSync(new URL(place(name), ROOT), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name);
  }
}
await Promise.all([work(), work(), work()]);
await browser.close();
