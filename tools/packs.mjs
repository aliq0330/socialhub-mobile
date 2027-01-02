/**
 * Packs many small bundled files into a few, because one Expo update may hold at most 1000 files (EAS refuses it only while publishing, after the merge).
 *   node tools/packs.mjs        (runs by itself after `npm install` / `npm ci`; run it again after adding, changing or removing one of these files)
 *
 * Packed: the 3D venues, the clothes, the racing game, the homes and the players of head football. The files themselves stay where they are; assets/packs/ is made here and is not in git.
 *   venue-<venue>.bin                      the building, its light and mirror picture, and the furniture only this venue has
 *   homes-pictures.bin                     the small pictures of the home builder's lists
 *   game-<game>.bin                        everything of one arcade game (balloons, its other arenas balloonscandy, balloonspirate and balloonsspace, chess, copsrobbers, dodgeball, dragon and its other passages dragonclock, dragonkraken and dragontemple, giantball, hideseek and its other places hideseekmuseum and hideseektoyshop, korebe, starship and its other places starshippolar and starshipsubmarine), and the places around the tables (rooms), the surfaces every game shares (textures) the sheets of the 3D cards (cards) and the games with only a file or two (small)
 *   store-<n>.bin                          the photographs of the game stores (assets/art/store)
 *   headball.bin                           the sculpted players of head football
 *   racing-<world>.bin, racing-worlds.bin   a world of SocialHub Racing; what several of its worlds use
 *   avatar-pictures.bin                    the picture of every garment and hairstyle on the creator's cards (assets/avatars/pictures)
 *   clothes-plain.bin                      the plain outfit; every other garment comes from the file server
 *   portraits.bin                          heads, tops and hair of the round pictures of people (assets/avatars/portraits)
 *   venues-<n>, racing-<n>, homes-<n>      everything else of the group. A file's content decides its pack: a new file changes one pack, not all of them,
 *                                          and the same picture under two names is stored once.
 * One pack: 'SHVP', the length of the list (uint32), the list as JSON { name: [offset, bytes, width, height] } (ASCII), then the files, each on a multiple of 4.
 * The app reads single files out of a pack (`src/core/packs`). The same files always give the same packs, byte for byte.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const OUT = path.join(ASSETS, 'packs');
const LIST = path.join(ROOT, 'src/core/packs/files.ts');

const written = [];
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function pictureSize(b, name) {
  if (b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (kind !== 'VP8 ') throw new Error(`${name}: lossless WebP is not read here`);
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  }
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; i < b.length; ) {
    const kind = b[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`${name}: no picture`);
}

/** Every .glb, .jpg, .png, .m4a and .bin in a folder of a group (`root` is the group's folder, names are counted from it). */
const files = (root, dir) => fs.readdirSync(path.join(ASSETS, root, dir)).filter((f) => /\.(glb|jpg|png|m4a|bin)$/.test(f)).sort().map((f) => `${dir}/${f}`);
const read = (root, name) => fs.readFileSync(path.join(ASSETS, root, name));
const hashOf = (b) => createHash('md5').update(b).digest('hex');

function write(pack, root, names) {
  const index = {};
  const parts = [];
  const same = new Map();
  let at = 0;
  for (const name of names) {
    const b = read(root, name);
    const hash = hashOf(b);
    if (!same.has(hash)) {
      same.set(hash, [at, b.length, ...(/\.(glb|m4a|bin)$/.test(name) ? [0, 0] : pictureSize(b, name))]);
      const pad = (4 - (b.length % 4)) % 4;
      parts.push(b, Buffer.alloc(pad));
      at += b.length + pad;
    }
    index[name] = same.get(hash);
  }
  let json = JSON.stringify(index);
  json = json.padEnd(Math.ceil(json.length / 4) * 4);
  const head = Buffer.alloc(8);
  head.write('SHVP', 'latin1');
  head.writeUInt32LE(json.length, 4);
  fs.writeFileSync(path.join(OUT, `${pack}.bin`), Buffer.concat([head, Buffer.from(json, 'latin1'), ...parts]));
  written.push(pack);
}

function spread(group, root, names, count) {
  const packs = Array.from({ length: count }, () => []);
  for (const name of names) packs[parseInt(hashOf(read(root, name)).slice(0, 8), 16) % count].push(name);
  packs.forEach((list, i) => write(`${group}-${i + 1}`, root, list));
  return packs.map((_, i) => `${group}-${i + 1}`);
}

// ---------------------------------------------------------------- venues
const venues = fs.readdirSync(path.join(ASSETS, 'venues')).filter((d) => fs.existsSync(path.join(ASSETS, 'venues', d, 'scene.glb'))).sort();
const users = new Map();
for (const v of venues) {
  const b = read('venues', `${v}/scene.glb`);
  const scene = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  for (const m of new Set(scene.scenes[0].extras.props.map((p) => p.m))) users.set(m, [...(users.get(m) ?? []), v]);
}
const models = files('venues', 'models');
const only = (f) => {
  const u = users.get(f.slice('models/'.length).replace(/(\.glb|_c\.jpg|_n\.jpg)$/, '')) ?? [];
  return u.length === 1 ? u[0] : null;
};
for (const v of venues) write(`venue-${v}`, 'venues', [...files('venues', v), ...models.filter((f) => only(f) === v)]);
const shared = spread('venues', 'venues', [...files('venues', 'textures'), ...files('venues', 'art'), ...files('venues', 'skies'), ...models.filter((f) => !only(f))], 6);

// ---------------------------------------------------------------- clothes, racing, homes
// Only the plain outfit that stands in for a garment that cannot be fetched (`creator3d/engine/standIn.ts`) travels with the app; every other garment comes from
// the file server (server/files, docs/ONLINE-FILES.md). `tools/files/collect.mjs` puts those files together for it, `src/core/online/files.ts` is the app's list of them.
const PLAIN = /^clothes\/(female_top_pink_tee(_normal)?|female_top_white_tee_base|male_top_white_tee(_base|_normal)?|(fe)?male_bottom_baggy_jeans(_base|_normal)?|(fe)?male_shoes_chunky_sneakers(_base|_normal)?|female_hair_long_layers|male_hair_layered|hair_strands_(base|normal))\.(glb|jpg)$/;
const garments = files('avatars', 'clothes');
write('clothes-plain', 'avatars', garments.filter((f) => PLAIN.test(f)));
const clothes = ['clothes-plain'];
// the pictures of the garments' cards; busts, faces, costumes, wings and poses are few and stay ordinary files
write('avatar-pictures', 'avatars', fs.readdirSync(path.join(ASSETS, 'avatars/pictures')).filter((f) => /^(fe)?male_/.test(f)).sort().map((f) => `pictures/${f}`));
// the layers of the round portraits (tools/avatars/pictures/portraits.mjs)
write('portraits', 'avatars', fs.readdirSync(path.join(ASSETS, 'avatars/portraits')).filter((f) => f.endsWith('.webp')).sort().map((f) => `portraits/${f}`));
const online = garments.filter((f) => !PLAIN.test(f));
// racing: the cars, one pack for each world, and what several worlds use
const racing = spread('racing', 'racing', files('racing', 'cars'), 1);
const worldList = fs.readFileSync(path.join(ROOT, 'src/features/games/games/racing/rendering/assetFiles.ts'), 'utf8').split('export const WORLD_FILES')[1];
// (a sound of no world in the list belongs to every world)
const worldsOf = new Map([...files('racing', 'world'), ...files('racing', 'sounds')].map((f) => [f, []]));
for (const [, id, block] of worldList.matchAll(/^  (\w+): \{\n([\s\S]*?)^  \},/gm)) for (const [, f] of block.matchAll(/'((?:world|sounds)\/[^']+)'/g)) worldsOf.get(f)?.push(id);
const racingWorlds = [...new Set([...worldsOf.values()].filter((w) => w.length === 1).map((w) => w[0]))].sort();
for (const id of [...racingWorlds, 'worlds']) {
  write(`racing-${id}`, 'racing', [...worldsOf].filter(([, w]) => (w.length === 1 ? w[0] : 'worlds') === id).map(([f]) => f));
  racing.push(`racing-${id}`);
}
const homes = spread('homes', 'homes', [...files('homes', 'models'), ...files('homes', 'surfaces')], 12);
write('homes-pictures', 'homes', files('homes', 'thumbs'));

// the photographs of the game stores, one file per good (tools/store-pictures)
const store = spread('store', 'art', fs.readdirSync(path.join(ASSETS, 'art/store')).filter((f) => f.endsWith('.webp')).sort().map((f) => `store/${f}`), 6);
write('headball', 'games/headball', ['body.glb', ...files('games/headball', 'heads')]);
// games whose scene always needs its files: one pack each
const games = ['balloons', 'balloonscandy', 'balloonspirate', 'balloonsspace', 'cards', 'chess', 'copsrobbers', 'dodgeball', 'dodgeballbeach', 'dodgeballice', 'dodgeballroof', 'dragon', 'dragonclock', 'dragonkraken', 'dragontemple', 'giantball', 'giantballharbor', 'giantballmoon', 'hockeylake', 'hockeyorbit', 'hockeydeep', 'giantballwinter', 'headballroof', 'headballsnow', 'headballstreet', 'hideseek', 'hideseekmuseum', 'hideseektoyshop', 'korebe', 'rooms', 'starship', 'starshippolar', 'starshipsubmarine', 'textures'];
for (const g of games) write(`game-${g}`, `games/${g}`, files(`games/${g}`, '.').map((f) => f.slice(2)));
// games with only a file or two share a pack; there a name begins with its folder
write('game-small', 'games', ['crowd', 'estate', 'golf', 'hockey', 'ornaments', 'pool'].flatMap((d) => files('games', d)));
games.push('small');

// ---------------------------------------------------------------- the list Metro reads
const req = (p) => `require('../../../assets/packs/${p}.bin')`;
const key = (k) => (/^[a-z_$][\w$]*$/i.test(k) ? k : `'${k}'`);
const list = (names) => `[\n${names.map((p) => `  ${req(p)},`).join('\n')}\n]`;
const text = `/* Written by tools/packs.mjs: the packs of bundled files. Do not edit by hand. */
/* eslint-disable @typescript-eslint/no-require-imports */

/** What Metro gives for a bundled file: a number on the phone, a small object or an address on the web. */
export type PackRef = number;

/** A venue's own pack: its building and the furniture only it has. */
export const VENUE_PACKS: Readonly<Record<string, PackRef>> = {
${venues.map((v) => `  ${key(v)}: ${req(`venue-${v}`)},`).join('\n')}
};

/** Surfaces, paintings and skies, and the furniture that several venues use (assets/venues). */
export const SHARED_VENUE_PACKS: readonly PackRef[] = ${list(shared)};

/** assets/avatars/clothes: the plain outfit; the other garments come from the file server (src/core/online) */
export const CLOTHES_PACKS: readonly PackRef[] = ${list(clothes)};

/** assets/avatars/pictures: the garments and hairstyles on the creator's cards */
export const CLOTH_PICTURE_PACKS: readonly PackRef[] = ${list(['avatar-pictures'])};

/** assets/avatars/portraits: the layers of the round pictures of people */
export const PORTRAIT_PACKS: readonly PackRef[] = ${list(['portraits'])};

/** assets/racing (the menu pictures are ordinary files) */
export const RACING_PACKS: readonly PackRef[] = ${list(racing)};

/** assets/homes: furniture, surfaces and small pictures of the home builder. Some of its furniture is in the venues' packs. */
export const HOMES_PACKS: readonly PackRef[] = ${list(homes)};
/** The small pictures of the furniture, surfaces and designs, for the lists. */
export const HOMES_PICTURES: readonly PackRef[] = ${list(['homes-pictures'])};

/** assets/art/store: the photographs of the game stores, one file per good. */
export const STORE_PACKS: readonly PackRef[] = ${list(store)};

/** assets/games/headball: the body and the heads (the ball is an ordinary file) */
export const HEADBALL_PACKS: readonly PackRef[] = ${list(['headball'])};

/** assets/games/<game>: everything of the game but its sounds */
export const GAME_PACKS = {
${games.map((g) => `  ${g}: ${list([`game-${g}`]).replace(/\n/g, '').replace(/ +/g, ' ').replace(',]', ']').replace('[ ', '[')},`).join('\n')}
} satisfies Readonly<Record<string, readonly PackRef[]>>;
`;
if (!fs.existsSync(LIST) || fs.readFileSync(LIST, 'utf8') !== text) fs.writeFileSync(LIST, text);
// ---------------------------------------------------------------- the list of the files on the file server
const ONLINE = path.join(ROOT, 'src/core/online/files.ts');
const row = (name) => {
  const b = read('avatars', name);
  const [w, h] = name.endsWith('.glb') ? [0, 0] : pictureSize(b, name);
  return `  '${name}': ['${createHash('sha256').update(b).digest('hex').slice(0, 20)}', ${b.length}, ${w}, ${h}],`;
};
const onlineText = `/* Written by tools/packs.mjs: the files that come from the file server (docs/ONLINE-FILES.md). Do not edit by hand. */

/** What the file is called on the server (the beginning of its SHA-256), its bytes, and the width and height of a picture (0 for a model). */
export type OnlineFile = readonly [hash: string, bytes: number, width: number, height: number];

/** Named by their place in assets/avatars. */
export const ONLINE_FILES: Readonly<Record<string, OnlineFile>> = {
${online.map(row).join('\n')}
};
`;
if (!fs.existsSync(ONLINE) || fs.readFileSync(ONLINE, 'utf8') !== onlineText) fs.writeFileSync(ONLINE, onlineText);
console.log(`${written.length} packs, ${(written.reduce((s, p) => s + fs.statSync(path.join(OUT, `${p}.bin`)).size, 0) / 1048576).toFixed(1)} MB`);
