import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ONLINE_FILES } from '../../online/files.ts';
import { PACK_HEAD_BYTES, packHeadSize, readPackIndex } from '../pack.ts';

const ROOT = resolve(import.meta.dirname, '../../../..');
const PACKS = join(ROOT, 'assets/packs');
const src = (f: string) => readFileSync(join(ROOT, 'src', f), 'utf8');
const LIST = src('core/packs/files.ts');
/** Group of packs -> its folder in assets/ and the names the app asks for. */
const names = (file: string, re: RegExp) => new Set([...src(file).matchAll(re)].map((m) => m[1]!));
const GROUPS: ReadonlyArray<{ pack: RegExp; root: string; asked: Set<string>; least?: number }> = [
  { pack: /^venues?-/, root: 'venues', asked: names('features/world/rendering/three/venue/assets.ts', /'([^'/]+\/[^'/]+\.(?:glb|jpg|bin))'/g) },
  { pack: /^clothes-/, root: 'avatars', asked: new Set([...names('features/avatar/creator3d/runtime/avatarAssets.ts', /[: ]'(clothes\/[^']+)'/g)].filter((f) => !(f in ONLINE_FILES))), least: 20 }, // the plain outfit; the rest: core/online
  { pack: /^racing-/, root: 'racing', asked: names('features/games/games/racing/rendering/assetFiles.ts', /'((?:cars|world|sounds)\/[^']+)'/g) },
  { pack: /^store-/, root: 'art', asked: new Set([...src('features/games/shop/pictures.ts').matchAll(/^ {2}(\w+): \[(.*)\]/gm)].flatMap((m) => [...m[2]!.matchAll(/'([^']+)'/g)].map((v) => `store/${m[1]!}_${v[1]!}.webp`))) },
  { pack: /^headball/, root: 'games/headball', asked: new Set(['body.glb', ...[...src('features/games/games/headball/skins.ts').split('export const HAIR')[1]!.split('};')[0]!.matchAll(/(\w+): '#/g)].map((m) => `heads/${m[1]!}.glb`)]), least: 11 },
  { pack: /^game-textures/, root: 'games/textures', asked: new Set(['features/games/kit/stage/table.ts', ...['checkers', 'domino', 'golf', 'headball', 'hoops', 'mangala', 'pool'].map((g) => `features/games/games/${g}/view/scene.ts`), 'features/games/games/korebe/view/hall.ts'].flatMap((f) => [...names(f, /packed\('textures', '([^']+)'\)/g)])), least: 14 },
  { pack: /^game-small/, root: 'games', asked: new Set(['checkers', 'domino', 'estate', 'fourup', 'golf', 'hockey', 'mangala', 'pool'].map((g) => `features/games/games/${g}/view/scene.ts`).concat('features/games/games/hockey/view/hall.ts', 'features/games/kit/stage/crowdPictures.ts').flatMap((f) => [...names(f, /packed\('small', '([^']+)'\)/g)])), least: 11 },
  { pack: /^game-cards/, root: 'games/cards', asked: names('features/games/kit/cards3d/sheets.ts', /packed\('cards', '([^']+)'\)/g), least: 7 },
  { pack: /^game-rooms/, root: 'games/rooms', asked: names('features/games/kit/stage/room.ts', /packed\('rooms', '([^']+)'\)/g), least: 9 },
  ...['balloonscandy', 'balloonspirate', 'balloonsspace'].map((g) => ({ pack: new RegExp(`^game-${g}`), root: `games/${g}`, asked: names('features/games/games/balloons/view/worlds.ts', new RegExp(`packed\\('${g}', '([^']+)'\\)`, 'g')), least: 2 })),
  ...['balloons', 'chess', 'copsrobbers', 'dodgeball', 'dragon', 'giantball', 'hideseek', 'korebe', 'starship'].map((g) => ({ pack: new RegExp(`^game-${g}\\b`), root: `games/${g}`, asked: new Set(['view', 'lobby'].filter((d) => existsSync(join(ROOT, 'src/features/games/games', g, d))).flatMap((d) => readdirSync(join(ROOT, 'src/features/games/games', g, d)).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`)).flatMap((f) => [...src(`features/games/games/${g}/${f}`).matchAll(new RegExp(`packed(?:Bytes)?\\((?:'${g}'|GAME_PACKS\\.${g}), '([^']+)'\\)`, 'g'))].map((m) => m[1]!))), least: 3 })),
];
const bytes = (f: string) => {
  const b = readFileSync(f);
  return { b, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer };
};

describe('packs of bundled files (npm install makes them: tools/packs.mjs)', () => {
  it('the list the app reads names exactly the packs that are there', () => {
    const listed = [...LIST.matchAll(/assets\/packs\/([^']+)'/g)].map((m) => m[1]!);
    assert.deepEqual([...listed].sort(), readdirSync(PACKS).sort());
    assert.ok(listed.length < 90, `${listed.length} packs`); // one more per game; the real limit, 1000 files in an update, is in core/__tests__/assetCount.test.ts
  });

  for (const g of GROUPS) {
    it(`${g.root}: every file the app asks for is in one pack, byte for byte, with its size, and nothing else is`, () => {
      const where = new Map<string, string>();
      for (const p of readdirSync(PACKS).filter((f) => g.pack.test(f))) {
        const { b, data } = bytes(join(PACKS, p));
        assert.ok(packHeadSize(data) <= PACK_HEAD_BYTES, `${p}: its list needs a second read`);
        for (const [name, e] of readPackIndex(data)) {
          assert.ok(!where.has(name), `${name} is in two packs`);
          where.set(name, p);
          assert.equal(e.offset % 4, 0, name);
          assert.ok(readFileSync(join(ROOT, 'assets', g.root, name)).equals(b.subarray(e.offset, e.offset + e.bytes)), `${name}: the packs are old, run node tools/packs.mjs`);
          assert.equal(e.width > 0 && e.height > 0, !/\.(glb|m4a|bin)$/.test(name), name);
        }
      }
      assert.ok(g.asked.size > (g.least ?? 50), `${g.asked.size} names`);
      assert.deepEqual([...where.keys()].sort(), [...g.asked].sort());
    });
  }

  it('a venue finds its furniture in its own pack or in the shared ones', () => {
    for (const p of readdirSync(PACKS).filter((f) => f.startsWith('venue-'))) {
      const id = p.slice('venue-'.length, -'.bin'.length);
      const near = new Set([p, ...readdirSync(PACKS).filter((f) => f.startsWith('venues-'))].flatMap((f) => [...readPackIndex(bytes(join(PACKS, f)).data).keys()]));
      const b = readFileSync(join(ROOT, 'assets/venues', id, 'scene.glb'));
      const scene = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { scenes: { extras: { props: { m: string }[] } }[] };
      for (const { m } of scene.scenes[0]!.extras.props) assert.ok(near.has(`models/${m}.glb`), `${id}: ${m}`);
    }
  });

  it('something that is no pack is refused', () => {
    assert.throws(() => packHeadSize(new ArrayBuffer(16)));
    assert.throws(() => packHeadSize(new ArrayBuffer(2)));
  });

  it('packs are made here and stay out of git', () => {
    assert.equal(execFileSync('git', ['ls-files', 'assets/packs'], { cwd: ROOT, encoding: 'utf8' }).trim(), '');
  });
});
