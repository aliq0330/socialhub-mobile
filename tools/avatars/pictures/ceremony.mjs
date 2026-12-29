/**
 * The wedding ceremony at chosen seconds, or as a film, drawn without a phone (needs Playwright; films need ffmpeg):
 *   node tools/avatars/pictures/ceremony.mjs <out.jpg|out.mp4> <step:seconds,seconds...|step:from-to> [...] [--who mf|ff|mm|fm] [--size 390x700] [--fps 24]
 *   [--shot ex,ey,ez,ax,ay,az,wide]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { studio } from './draw.mjs';

const args = process.argv.slice(2);
const opt = (name, or) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : or);
const [out, ...rest] = args;
const steps = rest.filter((a, i) => /^\w+:/.test(a) && !rest[i - 1]?.startsWith('--'));
const [w, h] = opt('size', '390x700').split('x').map(Number);
const fps = Number(opt('fps', 24));
const who = opt('who', 'mf');
const LOOK = {
  m: { sex: 'male', top: 'male_top_black_tuxedo', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_chelsea_boots', hair: 'male_hair_layered' },
  f: { sex: 'female', top: 'female_top_bridal_gown', shoes: 'female_shoes_bridal_flats', hair: 'female_hair_messy_updo' },
};
const REGISTRAR = { sex: 'female', top: 'female_top_black_blazer', bottom: 'female_bottom_black_pencil_skirt', shoes: 'female_shoes_black_ballet_flats', hair: 'female_hair_messy_updo' };
const own = opt('shot') ? (([a, b, c, d, e, f, wide]) => ({ eye: { x: a, y: b, z: c }, at: { x: d, y: e, z: f }, wide }))(opt('shot').split(',').map(Number)) : undefined;

const film = out.endsWith('.mp4');
const list = steps.flatMap((s) => {
  const [step, at] = s.split(':');
  const range = /^([\d.]+)-([\d.]+)$/.exec(at);
  if (!range) return at.split(',').map((t) => [step, Number(t), 0.7]);
  const n = Math.round((Number(range[2]) - Number(range[1])) * fps);
  return Array.from({ length: n }, (_, i) => [step, Number(range[1]) + i / fps, i ? 1 / fps : 0.7]);
});
const dir = mkdtempSync(path.join(tmpdir(), 'ceremony-'));
const app = await studio('ceremonyPage.ts');
const lanes = film ? 1 : Math.min(3, list.length);
await Promise.all(Array.from({ length: lanes }, async (_, lane) => {
  const page = await app.open();
  await page.evaluate(([looks, lead]) => window.begin(looks, lead), [[LOOK[who[0]], LOOK[who[1]], REGISTRAR], who === 'fm' ? 'b' : 'a']);
  for (let i = lane; i < list.length; i += lanes) {
    const [step, t, run] = list[i];
    const data = await page.evaluate((a) => window.frame(...a), [step, t, w, h, run, own]);
    writeFileSync(path.join(dir, `${String(i).padStart(5, '0')}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
  }
}));
await app.close();
const cols = Math.min(6, list.length);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(film ? fps : 1), '-i', path.join(dir, '%05d.jpg'), ...(film ? ['-c:v', 'libx264', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'] : ['-vf', `tile=${cols}x${Math.ceil(list.length / cols)}`, '-frames:v', '1']), out]);
rmSync(dir, { recursive: true });
