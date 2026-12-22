/**
 * Packs the ~760 files of the venues into about twenty, because one Expo update may hold at most 1000 files.
 *   node tools/venues/packs.mjs        (runs by itself after `npm install` / `npm ci`, and at the end of build.mjs)
 *
 * assets/venues/packs/ (made here, not in git):
 *   <venue>.bin      the building, its light and mirror picture, and the furniture only this venue has
 *   surfaces.bin     every surface, painting and sky
 *   models-<n>.bin   the furniture several venues share
 * One pack: 'SHVP', the length of the list (uint32), the list as JSON { name: [offset, bytes, width, height] } (ASCII), then the files, each on a multiple of 4.
 * The app reads single files out of a pack (`rendering/three/venue/pack.ts`). The same files always give the same packs, byte for byte.
 */
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(import.meta.dirname, '../../assets/venues');
const OUT = path.join(DIR, 'packs');
const SHARED = 3;

const files = (dir) => fs.readdirSync(path.join(DIR, dir)).filter((f) => /\.(glb|jpg)$/.test(f)).sort().map((f) => `${dir}/${f}`);

function jpegSize(b, name) {
  for (let i = 2; i < b.length; ) {
    const kind = b[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`${name}: not a JPEG`);
}

function write(name, list) {
  const index = {};
  const parts = [];
  let at = 0;
  for (const f of list) {
    const b = fs.readFileSync(path.join(DIR, f));
    index[f] = [at, b.length, ...(f.endsWith('.jpg') ? jpegSize(b, f) : [0, 0])];
    const pad = (4 - (b.length % 4)) % 4;
    parts.push(b, Buffer.alloc(pad));
    at += b.length + pad;
  }
  let json = JSON.stringify(index);
  json = json.padEnd(Math.ceil(json.length / 4) * 4);
  const head = Buffer.alloc(8);
  head.write('SHVP', 'latin1');
  head.writeUInt32LE(json.length, 4);
  fs.writeFileSync(path.join(OUT, `${name}.bin`), Buffer.concat([head, Buffer.from(json, 'latin1'), ...parts]));
}

const venues = fs.readdirSync(DIR).filter((d) => fs.existsSync(path.join(DIR, d, 'scene.glb'))).sort();
const users = new Map();
for (const v of venues) {
  const b = fs.readFileSync(path.join(DIR, v, 'scene.glb'));
  const scene = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  for (const m of new Set(scene.scenes[0].extras.props.map((p) => p.m))) users.set(m, [...(users.get(m) ?? []), v]);
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const models = files('models');
const usersOf = (f) => users.get(f.slice('models/'.length).replace(/(\.glb|_c\.jpg|_n\.jpg)$/, '')) ?? [];
for (const v of venues) write(v, [...files(v), ...models.filter((f) => usersOf(f).length === 1 && usersOf(f)[0] === v)]);
write('surfaces', [...files('textures'), ...files('art'), ...files('skies')]);
const shared = models.filter((f) => usersOf(f).length > 1);
for (let i = 0; i < SHARED; i++) write(`models-${i + 1}`, shared.slice(Math.round((i * shared.length) / SHARED), Math.round(((i + 1) * shared.length) / SHARED)));
