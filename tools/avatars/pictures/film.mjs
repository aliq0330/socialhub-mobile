// Films (or a contact sheet) of the movements for two, with the app's own avatars, to look at them before they go into the app (needs Playwright, ffmpeg):
//   node tools/avatars/pictures/film.mjs <out folder> [--only Kissing,Salsa_pair] [--sheet 12] [--fps 24] [--who mf|ff|mm] [--from 0] [--to 99] [--turn 80] [--tall 0.8 --middle 1.4]
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { createDefaultCreatorConfig } from '../../../src/features/avatar/creator3d/engine/config.ts';
import { studio } from './draw.mjs';

const [out, ...rest] = process.argv.slice(2);
const opt = (n, d) => { const i = rest.indexOf(`--${n}`); return i < 0 ? d : rest[i + 1]; };
const WEAR = {
  m: { ...createDefaultCreatorConfig('male'), top: 'male_top_black_tuxedo', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_chelsea_boots', hair: 'male_hair_layered' },
  f: { ...createDefaultCreatorConfig('female'), top: 'female_top_bridal_gown', shoes: 'female_shoes_bridal_flats', hair: 'female_hair_messy_updo', eyeColor: 'brown' },
};
const VIEW = {
  Kissing: { tall: 2.1, middle: 0.95, turn: 80 },
  Handshake: { tall: 2.3, middle: 0.95, turn: 80 },
  Salsa_pair: { tall: 2.6, middle: 0.95, turn: 0, follow: true },
  Arm_in_arm: { tall: 2.3, middle: 0.95, turn: 25, follow: true },
  Hand_in_hand: { tall: 2.3, middle: 0.95, turn: 205, follow: true },
  High_five: { tall: 3.2, middle: 1.0, turn: 90, follow: true },
  Chicken_pair: { tall: 2.6, middle: 0.95, turn: 90, follow: true },
  Whirl: { tall: 2.8, middle: 0.95, turn: 0, follow: true },
  Hands_on_shoulders: { tall: 2.3, middle: 0.95, turn: 90, follow: true },
  Pass_a_drink: { tall: 2.5, middle: 0.95, turn: -70, follow: true },
};
const who = opt('who', 'mf');
const sheet = Number(opt('sheet', 0));
const fps = Number(opt('fps', 24));
const { open, close } = await studio('filmPage.ts');
mkdirSync(out, { recursive: true });
await Promise.all(
  (opt('only') ? opt('only').split(',') : Object.keys(VIEW)).map(async (name) => {
    const page = await open();
    const size = sheet ? [300, 380] : [720, 900];
    const seconds = await page.evaluate((f) => window.begin(f), { a: WEAR[who[0]], b: WEAR[who[1]], clips: [`${name}_lead`, `${name}_follow`], width: size[0], height: size[1], ...VIEW[name], ...(opt('tall') ? { tall: Number(opt('tall')), middle: Number(opt('middle', 0.95)) } : null) });
    const from = Number(opt('from', 0));
    const to = Math.min(seconds, Number(opt('to', 999)));
    const n = sheet || Math.floor((to - from) * fps);
    const dir = path.join(out, `_${name}`);
    mkdirSync(dir, { recursive: true });
    for (let i = 0; i < n; i += 1) {
      const t = from + ((to - from) * i) / n;
      const data = await page.evaluate(([at, turn]) => window.frame(at, turn), [t, opt('turn') ? Number(opt('turn')) : undefined]);
      writeFileSync(path.join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
    }
    const input = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, '%04d.jpg')];
    if (sheet) execFileSync('ffmpeg', [...input, '-vf', `tile=6x${Math.ceil(n / 6)}`, '-frames:v', '1', path.join(out, `${name}.jpg`)]);
    else execFileSync('ffmpeg', [...input, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', path.join(out, `${name}.mp4`)]);
    rmSync(dir, { recursive: true });
    console.log(name, seconds.toFixed(2), 's');
  }),
);
await close();
