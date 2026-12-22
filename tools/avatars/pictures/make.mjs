// Draws the pictures of the creator screen into assets/avatars/pictures/: every garment and the wings on its own, every costume on
// its body, both busts, every face and every animation. Run it after a garment, a face, a clip or a body is added or changed (needs Playwright with Chromium):
// node tools/avatars/pictures/make.mjs            all pictures, and the list src/features/avatar/creator3d/pictures.ts
// node tools/avatars/pictures/make.mjs male_hair  only the pictures whose name matches, and the list
import { build } from 'esbuild';
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

import { CLOTHES } from '../../../src/features/avatar/creator3d/engine/clothes.ts';
import { createDefaultCreatorConfig } from '../../../src/features/avatar/creator3d/engine/config.ts';
import { COSTUMES } from '../../../src/features/avatar/creator3d/engine/costumes.ts';
import { AVATAR_CLIPS, FACE_IDS, SEXES, WING_IDS } from '../../../src/features/avatar/creator3d/engine/types.ts';

const here = import.meta.dirname;
const root = path.join(here, '..', '..', '..');
const out = path.join(root, 'assets', 'avatars', 'pictures');
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;

const bundle = await build({
  entryPoints: [path.join(here, 'page.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  tsconfigRaw: '{}',
  plugins: [
    {
      name: 'app-assets',
      setup(b) {
        b.onResolve({ filter: /^\.\/files$/ }, () => ({ path: path.join(here, 'files.ts') }));
        b.onResolve({ filter: /\.(glb|jpg|png)$/ }, (a) => ({ path: path.join(a.resolveDir, a.path), namespace: 'asset' }));
        b.onLoad({ filter: /.*/, namespace: 'asset' }, (a) => ({ contents: `module.exports = ${JSON.stringify(`/${path.relative(root, a.path)}`)}` }));
      },
    },
  ],
});

/** What the avatar wears in the busts and the animations. */
const DRESSED = { female: { top: 'female_top_navy_puffer_coat', eyeColor: 'brown' }, male: { top: 'male_sweater_taupe_knit' } };
const HEIGHT = { female: 1.66, male: 1.78 };
/** Top and bottom of a face's picture, metres. */
const FACE_SPAN = { female: [1.618, 1.32], male: [1.73, 1.42] };
/** The moment of each clip that shows it best, and the side it is seen from. */
const POSE = {
  Idle_11: [1, 24],
  Idle_12: [1.2, 24],
  Walking: [0.25, 24],
  Running: [0.2, 24],
  Big_Heart_Gesture: [2.2, 24],
  Cheer_with_Both_Hands_1: [1.4, 24],
  Scheming_Hand_Rub: [1.5, 24],
  Stand_Clap_and_Sit_Down: [1, 50],
  Step_Right_for_Exercise: [0.8, 24],
  mage_soell_cast_4: [1.2, -48],
  Walk_Backward_with_Grenade_inplace: [0.5, 24],
  Sit_and_Drink: [2, -62],
  Fall1: [0.6, 40],
};
/** How each kind of garment is photographed. */
const GARMENT_VIEW = { top: [-18, 0.05], bottom: [-18, 0.05], shoes: [-42, 0.3], hair: [-28, 0.05] };

/** How far a costume's headwear rises over the head, metres (absent: a cap or a crown). */
const TALL = { male_black_knight: 0.27, male_wizard: 0.23, male_viking: 0.12, female_viking: 0.12, female_witch: 0.22 };

const base = (sex) => ({ ...createDefaultCreatorConfig(sex), ...DRESSED[sex] });
const jobs = [];
for (const c of CLOTHES) {
  const [turn, pitch] = GARMENT_VIEW[c.slot];
  jobs.push({ name: c.id, config: { ...createDefaultCreatorConfig(c.sex), [c.slot]: c.id }, clip: 'Idle_11', at: 0.05, turn, pitch, width: 480, height: 420, box: [370, 372], pair: c.slot === 'shoes' });
}
// a costume is worn on the card: from the top of its headwear to the hips
for (const c of COSTUMES) {
  const top = HEIGHT[c.sex] + (TALL[c.id] ?? 0.07);
  jobs.push({ name: `costume_${c.id}`, config: { ...createDefaultCreatorConfig(c.sex), ...c.wear }, clip: 'Idle_11', at: 0.05, turn: c.sex === 'female' ? -20 : 20, pitch: 0.05, width: 480, height: 352, span: [top, HEIGHT[c.sex] * 0.52] });
}
for (const id of WING_IDS) jobs.push({ name: `wings_${id}`, config: { ...base('female'), wings: id }, clip: 'Idle_11', at: 0.05, turn: 180, pitch: 0.05, width: 440, height: 520, span: wingSpan() });
for (const sex of SEXES) {
  const h = HEIGHT[sex];
  jobs.push({ name: `bust_${sex}`, config: base(sex), clip: 'Idle_11', at: 0.05, turn: sex === 'female' ? -14 : 14, pitch: 0.05, width: 480, height: 480, span: [h + 0.03, h - 0.42] });
  // the face the body was made with, and the other face models of that body
  for (const faceId of [undefined, ...FACE_IDS.filter((id) => id.startsWith(`${sex}_`))]) {
    jobs.push({ name: `face_${faceId ?? sex}`, config: { ...createDefaultCreatorConfig(sex), ...(faceId ? { faceId } : null) }, clip: 'Idle_11', at: 0.05, turn: 0, pitch: -0.05, width: 312, height: 360, span: FACE_SPAN[sex], aside: 0.012 });
  }
  for (const clip of AVATAR_CLIPS) {
    if (!POSE[clip]) throw new Error(`no moment chosen for the clip ${clip}: add it to POSE`);
    const [at, turn] = POSE[clip];
    jobs.push({ name: `pose_${sex}_${clip}`, config: base(sex), clip, at, turn, pitch: 0.05, width: 300, height: 420, span: [h * 1.14, -0.04], shadow: true });
  }
}
/** The wings' card is a cut of the creator's own head-to-hips shot from behind: head at 158/844, hips at 520/844 of the picture. */
function wingSpan() {
  const h = HEIGHT.female;
  const perPx = (h * 0.5) / (520 - 158);
  const top = h + 158 * perPx;
  return [top, top - 844 * perPx];
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = http.createServer((q, a) => {
  const url = decodeURIComponent(q.url.split('?')[0]);
  if (url === '/') return a.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><script src="/page.js"></script>');
  if (url === '/page.js') return a.writeHead(200, { 'content-type': 'text/javascript' }).end(bundle.outputFiles[0].text);
  const f = path.join(root, url);
  if (!f.startsWith(path.join(root, 'assets')) || !existsSync(f)) return a.writeHead(404).end();
  a.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' });
  return createReadStream(f).pipe(a);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

mkdirSync(out, { recursive: true });
const { chromium } = createRequire('/')('playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const queue = jobs.filter((j) => !only || only.test(j.name));
let failed = 0;
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    for (let j = queue.shift(); j; j = queue.shift()) {
      try {
        const data = await page.evaluate((p) => window.draw(p), j);
        if (!data.startsWith('data:image/webp')) throw new Error('this browser cannot write WebP');
        writeFileSync(path.join(out, `${j.name}.webp`), Buffer.from(data.split(',')[1], 'base64'));
      } catch (e) {
        failed += 1;
        console.error(j.name, String(e));
      }
    }
  }),
);
await browser.close();
server.close();

// ---- the list of the pictures (Metro needs a literal require for each)
const line = (key, name) => `  ${key}: require('../../../../assets/avatars/pictures/${name}.webp'),`;
writeFileSync(
  path.join(root, 'src', 'features', 'avatar', 'creator3d', 'pictures.ts'),
  `// Written by tools/avatars/pictures/make.mjs: do not edit by hand.
import type { AvatarClipId, ClothId, FaceId, Sex, WingId } from './engine/types.ts';

/** The pictures on the creator's cards (\`assets/avatars/pictures/\`), drawn from the avatars' own 3D files. */
export const CLOTH_PICTURES: Readonly<Record<ClothId, number>> = {
${CLOTHES.map((c) => line(c.id, c.id)).join('\n')}
};

/** The costumes, by their id. */
export const COSTUME_PICTURES: Readonly<Record<string, number>> = {
${COSTUMES.map((c) => line(c.id, `costume_${c.id}`)).join('\n')}
};

export const WING_PICTURES: Readonly<Record<WingId, number>> = {
${WING_IDS.map((id) => line(id, `wings_${id}`)).join('\n')}
};

export const BUST_PICTURES: Readonly<Record<Sex, number>> = {
${SEXES.map((s) => line(s, `bust_${s}`)).join('\n')}
};

/** The face models, and under the body's name the face it was made with. */
export const FACE_PICTURES: Readonly<Record<Sex | FaceId, number>> = {
${[...SEXES, ...FACE_IDS].map((id) => line(id, `face_${id}`)).join('\n')}
};

export const POSE_PICTURES: Readonly<Record<Sex, Readonly<Record<AvatarClipId, number>>>> = {
${SEXES.map((s) => `  ${s}: {\n${AVATAR_CLIPS.map((c) => `  ${line(c, `pose_${s}_${c}`)}`).join('\n')}\n  },`).join('\n')}
};
`,
);
const files = readdirSync(out);
const missing = jobs.filter((j) => !files.includes(`${j.name}.webp`)).map((j) => j.name);
const extra = files.filter((f) => !jobs.some((j) => `${j.name}.webp` === f));
console.log(`${files.length} pictures, ${Math.round(files.reduce((n, f) => n + statSync(path.join(out, f)).size, 0) / 1024)} KB`);
if (missing.length) console.log('missing:', missing.join(', '));
if (extra.length) console.log('no longer used (delete them):', extra.join(', '));
process.exitCode = failed || missing.length ? 1 : 0;
