#!/usr/bin/env node
/**
 * Last step of a venue: node tools/venues/build.mjs <bake dir> <models dir> [venue ...]
 * Takes what scenes/bake.py wrote (<bake dir>/<venue>/) and makes the files the app loads:
 *   assets/venues/<venue>/scene.glb   the building, and in its extras where the furniture stands and how it is lit
 *   assets/venues/<venue>/light.jpg   the light map (written by Pillow in bake order, see pictures below)
 *   assets/venues/<venue>/env.jpg     the room's mirror picture
 *   assets/venues/<venue>/dir.jpg, light.bin   fine light only: where the light on the building comes from, and the light on every corner of the furniture
 *   assets/venues/models/             only the models some venue or the homes' catalogue really uses; assets/venues/textures/ likewise for the venues
 *   src/features/world/rendering/three/venue/assets.ts   the list of all files for Metro
 *   src/features/world/engine/layouts/solids.ts          the solid boxes of the furniture for the walking engine, and the cushion heights
 * Without venue names it only refreshes the two lists and the model folder from what is already in assets/venues.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readNpz, writeGlb } from './glb.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'assets/venues');
const MODELS = path.join(OUT, 'models');
const [bake, models, ...only] = process.argv.slice(2);
const FILES = ['cafe', 'cinema-hall', 'wedding-registry-office', 'game-arcade', 'nightclub', 'concert-arena', 'restaurant', 'park', 'stadium', 'shopping-mall', 'beach', 'hotel-lobby', 'home', 'courtroom', 'festival', 'park-evening', 'cafe-sunset', 'cafe-evening'];
/** The same place in another light: its furniture and seats are the ones of the day. */
const OTHER_LIGHT = /-(evening|sunset)$/;
const mod = (id) => id.replaceAll('-', '_');
fs.mkdirSync(MODELS, { recursive: true });

/** Longest triangle side near the people (metres); far away it may be half the distance to the room. */
const MAX_SIDE = 6;
/** Leaves, bottles and lamps of light: many copies, and no eye sees light change along them. The light from six sides is enough and saves about 2 MB. */
const PLAIN = new Set(['flowerbunch', 'tree_bush2', 'tree_ficus', 'pachira', 'monstera', 'plantbush', 'plantsmall', 'bottleset', 'bottlesb', 'bottlesc', 'winebottles', 'chandelier3']);
/** The light on corners without the pieces of PLAIN; the batches that stay are told where theirs begins now. */
function compact(props, all) {
  const fine = props.filter((b) => b.v !== undefined).sort((a, b) => a.v - b.v);
  const parts = [];
  let run = 0;
  fine.map((b, i) => [b, b.v, fine[i + 1]?.v ?? all.length / 3]).forEach(([b, from, to]) => {
    if (PLAIN.has(b.m)) return void delete b.v;
    b.v = run;
    run += to - from;
    parts.push(all.subarray(from * 3, to * 3));
  });
  return Buffer.concat(parts);
}

/**
 * Cuts big triangles: a floor made of two triangles has corners right beside the camera, and there its depth is so coarse on some devices that it covers the rug
 * lying 1 cm above it. A side is cut or kept by its own length and place only, so two triangles that share it stay joined.
 */
function cutBig(g, room) {
  const arrays = [[g.pos, 3], [g.nor, 3], [g.uv, 2], [g.uv2, 2], [g.col, 4]].map(([a, w]) => ({ d: Array.from(a), w }));
  const p = arrays[0].d;
  const middles = new Map();
  const middle = (i, j) => {
    const key = i < j ? `${i}_${j}` : `${j}_${i}`;
    let q = middles.get(key);
    if (q === undefined) {
      q = p.length / 3;
      for (const { d, w } of arrays) for (let c = 0; c < w; c++) d.push((d[i * w + c] + d[j * w + c]) / 2);
      middles.set(key, q);
    }
    return q;
  };
  /** How much too long a side is (1 = as long as it may be). */
  const excess = (i, j) => {
    const at = [0, 1, 2].map((c) => (p[i * 3 + c] + p[j * 3 + c]) / 2);
    const away = Math.hypot(...at.map((v, c) => Math.max(room[c * 2] - v, 0, v - room[c * 2 + 1])));
    return Math.hypot(...[0, 1, 2].map((c) => p[i * 3 + c] - p[j * 3 + c])) / Math.max(MAX_SIDE, away / 2);
  };
  const out = [];
  const todo = [];
  const idx = g.lods[0];
  for (let i = idx.length - 3; i >= 0; i -= 3) todo.push([idx[i], idx[i + 1], idx[i + 2]]);
  while (todo.length) {
    const [a, b, c] = todo.pop();
    const [x, y, z] = [excess(a, b), excess(b, c), excess(c, a)];
    const most = Math.max(x, y, z);
    if (most <= 1) out.push(a, b, c);
    else if (most === x) todo.push([middle(a, b), b, c], [a, middle(a, b), c]);
    else if (most === y) todo.push([a, middle(b, c), c], [a, b, middle(b, c)]);
    else todo.push([middle(c, a), b, c], [a, b, middle(c, a)]);
  }
  const [pos, nor, uv, uv2, col] = arrays.map(({ d }) => d);
  return { ...g, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(uv), uv2: Float32Array.from(uv2), col: Uint8Array.from(col), lods: [Uint32Array.from(out)] };
}

for (const id of only) {
  const dir = path.join(bake, mod(id));
  const { scene, mats, solids, seats } = JSON.parse(fs.readFileSync(path.join(dir, 'scene.json'), 'utf8'));
  const npz = readNpz(fs.readFileSync(path.join(dir, 'shell.npz')));
  const groups = [];
  for (const key of ['a', 'b']) {
    const names = path.join(dir, `names_${key}.json`);
    if (!npz[`${key}_p`]) continue;
    const list = JSON.parse(fs.readFileSync(names, 'utf8'));
    const [p, n, uv, lm, c, t, k] = ['p', 'n', 'uv', 'lm', 'c', 't', 'k'].map((x) => npz[`${key}_${x}`]);
    list.forEach((name, mi) => {
      const map = new Map();
      const verts = [];
      const idx = [];
      const seen = new Map();
      for (let i = 0; i < k.length; i++) {
        if (k[i] !== mi) continue;
        for (let j = 0; j < 3; j++) {
          const v = t[i * 3 + j];
          let q = map.get(v);
          if (q === undefined) {
            // the same corner used by two cells of one patch is one vertex
            const id = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2], n[v * 3], n[v * 3 + 1], n[v * 3 + 2], uv[v * 2], uv[v * 2 + 1], lm[v * 2], lm[v * 2 + 1], c[v * 4], c[v * 4 + 3]].map((x) => Math.round(x * 5000)).join();
            q = seen.get(id);
            if (q === undefined) {
              q = verts.length;
              verts.push(v);
              seen.set(id, q);
            }
            map.set(v, q);
          }
          idx.push(q);
        }
      }
      if (!idx.length) return;
      const m = mats[name];
      const take = (a, w, scale = 1) => Float32Array.from(verts.flatMap((v) => Array.from({ length: w }, (_, j) => a[v * w + j] * scale)));
      groups.push({
        name,
        extras: Object.fromEntries(Object.entries({ kind: m.kind, tex: m.tex, gloss: m.gloss, rough: m.rough, metal: m.metal, double: m.double || undefined, hangs: m.hangs || undefined }).filter(([, v]) => v !== null && v !== undefined && v !== 0)),
        pos: take(p, 3),
        nor: take(n, 3),
        uv: take(uv, 2),
        uv2: take(lm, 2),
        col: Uint8Array.from(verts.flatMap((v) => [0, 1, 2, 3].map((j) => Math.round(Math.max(0, Math.min(1, c[v * 4 + j])) * 255)))),
        lods: [Uint32Array.from(idx)],
      });
    });
  }
  const dst = path.join(OUT, id);
  fs.mkdirSync(dst, { recursive: true });
  scene.id = id;
  const cut = groups.map((g) => cutBig(g, scene.room));
  if (scene.fine) fs.writeFileSync(path.join(dst, 'light.bin'), compact(scene.props, fs.readFileSync(path.join(dir, 'corners.bin'))));
  const glb = writeGlb(cut, { ...scene, solids, seats });
  fs.writeFileSync(path.join(dst, 'scene.glb'), glb);
  execFileSync(process.env.VENUE_PYTHON ?? 'python3', ['-I', '-c', `
import os, sys
from PIL import Image
a, b = sys.argv[1:3]
Image.open(a + '/light.png').save(b + '/light.jpg', quality=82 if os.path.exists(a + '/dir.png') else 88, optimize=True, subsampling=0)
Image.open(a + '/env.png').save(b + '/env.jpg', quality=86, optimize=True, subsampling=0)
if os.path.exists(a + '/dir.png'):
    Image.open(a + '/dir.png').save(b + '/dir.jpg', quality=74, optimize=True, subsampling=0)
`, dir, dst]);
  const size = ['scene.glb', 'light.jpg', 'env.jpg', ...(scene.fine ? ['dir.jpg', 'light.bin'] : [])].map((f) => Math.round(fs.statSync(path.join(dst, f)).size / 1024));
  console.log(id, 'KB glb/light/env/dir/corners', size.join('/'), 'triangles', cut.reduce((s, g) => s + g.lods[0].length / 3, 0), 'surfaces', groups.length, 'furniture', scene.props.reduce((s, b) => s + b.i.length / 6, 0), 'of', scene.props.length, 'kinds');
}

// ---------------------------------------------------------------- lists
const read = (id) => {
  const f = path.join(OUT, id, 'scene.glb');
  if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  return { extras: j.scenes[0].extras, mats: j.materials };
};
const scenes = new Map(FILES.map((id) => [id, read(id)]).filter(([, s]) => s));
const used = new Set();
const surfaces = new Set();
const skies = new Set();
for (const s of scenes.values()) {
  for (const p of s.extras.props) used.add(p.m);
  for (const m of s.mats) if (m.extras?.tex) surfaces.add(m.extras.tex);
  if (s.extras.sky) skies.add(s.extras.sky.name);
}
for (const m of used) for (const e of ['.glb', '_c.jpg', '_n.jpg']) if (models && fs.existsSync(path.join(models, m + e))) fs.copyFileSync(path.join(models, m + e), path.join(MODELS, m + e));
// people furnish their homes with these models too (tools/homes/venue_items.json): one that no venue shows any more stays for them
for (const [m, [, more]] of Object.entries(JSON.parse(fs.readFileSync(new URL('../homes/venue_items.json', import.meta.url), 'utf8')))) if (!more.root || more.root === 'venues') used.add(m);
for (const f of fs.readdirSync(MODELS)) if (!used.has(f.replace(/(\.glb|_c\.jpg|_n\.jpg)$/, ''))) fs.rmSync(path.join(MODELS, f));

const at = '../../../../../../assets/venues/packs';
const q = (k) => (/^[a-z_$][\w$]*$/i.test(k) ? k : `'${k}'`);
const has = (f) => fs.existsSync(path.join(OUT, f));
const line = (k, v) => `  ${q(k)}: ${v},`;
const file = (f) => `'${f}'`;
const pack = (f) => `require('${at}/${f}.bin')`;
const fineTex = new Set([...scenes.values()].filter((s) => s.extras.fine).flatMap((s) => s.mats.map((m) => m.extras?.tex)));
const bumps = [...surfaces].sort().filter((t) => fineTex.has(t) && has(`textures/${t}_n.jpg`)).map((t) => line(t, file(`textures/${t}_n.jpg`)));
// pictures of walls and floors that no venue shows are not carried along (their recipes stay in textures.json)
const wanted = new Set([...surfaces].flatMap((t) => [`${t}.jpg`, ...(fineTex.has(t) ? [`${t}_n.jpg`] : [])]));
for (const f of fs.readdirSync(path.join(OUT, 'textures'))) if (!wanted.has(f)) fs.rmSync(path.join(OUT, 'textures', f));
const tex = [...surfaces].sort().map((t) => line(t, file(has(`textures/${t}.jpg`) ? `textures/${t}.jpg` : `art/${t}.jpg`)));
fs.writeFileSync(
  path.join(ROOT, 'src/features/world/rendering/three/venue/assets.ts'),
  `/* Written by tools/venues/build.mjs: the files of the dressed venues (names under assets/venues) and the packs they travel in (tools/packs.mjs). Do not edit by hand. */
/* eslint-disable @typescript-eslint/no-require-imports */

/** A file's name under assets/venues, as the packs list it. */
export type FileRef = string;
export interface SceneFiles {
  scene: FileRef;
  light: FileRef;
  env: FileRef;
  /** Fine light: where the light on the building comes from, and the light on every corner of the furniture. */
  dir?: FileRef;
  corners?: FileRef;
}

export const VENUE_SCENES: Readonly<Record<string, SceneFiles>> = {
${[...scenes.keys()].map((id) => line(id, `{ scene: ${file(`${id}/scene.glb`)}, light: ${file(`${id}/light.jpg`)}, env: ${file(`${id}/env.jpg`)}${scenes.get(id).extras.fine ? `, dir: ${file(`${id}/dir.jpg`)}, corners: ${file(`${id}/light.bin`)}` : ''} }`)).join('\n')}
};

/** A model's mesh, its colours and its bumps (or the cut-out of leaves). */
export const VENUE_MODELS: Readonly<Record<string, readonly [FileRef, FileRef, FileRef | null]>> = {
${[...used].sort().map((m) => line(m, `[${file(`models/${m}.glb`)}, ${file(`models/${m}_c.jpg`)}, ${has(`models/${m}_n.jpg`) ? file(`models/${m}_n.jpg`) : 'null'}]`)).join('\n')}
};

export const VENUE_SURFACES: Readonly<Record<string, FileRef>> = {
${tex.join('\n')}
};

/** Bumps and roughness of the surfaces (only venues with fine light read them). */
export const VENUE_BUMPS: Readonly<Record<string, FileRef>> = {
${bumps.join('\n')}
};

/** Single pictures (paintings, posters, signs): they are shown once, never repeated. */
export const VENUE_ART: ReadonlySet<string> = new Set([${[...surfaces].sort().filter((t) => !has(`textures/${t}.jpg`)).map((t) => `'${t}'`).join(', ')}]);

export const VENUE_SKIES: Readonly<Record<string, FileRef>> = {
${[...skies].sort().map((s) => line(s, file(`skies/${s}.jpg`))).join('\n')}
};
`,
);
fs.writeFileSync(
  path.join(ROOT, 'src/features/world/engine/layouts/solids.ts'),
  `/* Written by tools/venues/build.mjs from the scene files in tools/venues/scenes: the solid furniture of every venue. Do not edit by hand. */
import type { Rect } from '../types.ts';

type Box = readonly [minX: number, maxX: number, minZ: number, maxZ: number];

const BOXES: Readonly<Record<string, readonly Box[]>> = {
${[...scenes].filter(([id]) => !OTHER_LIGHT.test(id)).map(([id, s]) => `  ${q(id)}: [\n${s.extras.solids.map((b) => `    [${b.join(', ')}],`).join('\n')}\n  ],`).join('\n')}
};

/** Height of the seat cushions above the floor they stand on, where a venue has different kinds of seats. */
export const SEAT_TOPS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
${[...scenes].filter(([id]) => !OTHER_LIGHT.test(id)).map(([id, s]) => `  ${q(id)}: { ${Object.entries(s.extras.seats).map(([k, v]) => `${q(k)}: ${v}`).join(', ')} },`).join('\n')}
};

export function venueSolids(venueId: string): Rect[] {
  return (BOXES[venueId] ?? []).map(([minX, maxX, minZ, maxZ]) => ({ minX, maxX, minZ, maxZ }));
}
`,
);
const kb = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((s, f) => s + (f.isDirectory() ? kb(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size / 1024), 0);
console.log('venues', scenes.size, 'models used', used.size, 'all assets MB', (kb(OUT) / 1024).toFixed(1));
await import('../packs.mjs');
