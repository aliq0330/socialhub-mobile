import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { isWalkable } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { SEAT_TOPS } from '../../../engine/layouts/solids.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { SEAT_REACH_FAR, seatApproaches } from '../../../engine/pathfinding.ts';
import type { WorldLayout } from '../../../engine/types.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { bytesOf } from '../venue/glb.ts';
import { PACK_HEAD_BYTES, packHeadSize, readPackIndex } from '../venue/pack.ts';
import { ASSETS, assertSigns, jpegSize, readGlb, readScene, walkableFromSpawn } from './support.ts';

const SCENES = [...BUILT_IN_LAYOUTS.map((l) => ({ id: l.venueId, layout: l })), { id: 'park-evening', layout: BUILT_IN_LAYOUTS.find((l) => l.venueId === 'park')! }];
const LIST = fs.readFileSync(path.join(import.meta.dirname, '../venue/assets.ts'), 'utf8');
const listed = new Set([...LIST.matchAll(/'([^'/]+\/[^'/]+\.(?:glb|jpg))'/g)].map((m) => m[1]!));
const has = (file: string) => listed.has(file) && fs.existsSync(path.join(ASSETS, file));

const reach = new Map<string, Array<[number, number]>>();
const walk = (l: WorldLayout) => {
  let r = reach.get(l.venueId);
  if (!r) reach.set(l.venueId, (r = walkableFromSpawn(l)));
  return r;
};

describe('venue files', () => {
  it('every file the app bundles is there, and nothing lies around unused', () => {
    for (const f of listed) assert.ok(fs.existsSync(path.join(ASSETS, f)), f);
    const all: string[] = [];
    const scan = (dir: string) => {
      for (const e of fs.readdirSync(path.join(ASSETS, dir), { withFileTypes: true })) {
        const f = dir ? `${dir}/${e.name}` : e.name;
        if (e.isDirectory()) scan(f);
        else all.push(f);
      }
    };
    scan('');
    assert.deepEqual(all.filter((f) => /\.(glb|jpg)$/.test(f) && !listed.has(f)), []);
    const total = all.filter((f) => !f.startsWith('packs/')).reduce((s, f) => s + fs.statSync(path.join(ASSETS, f)).size, 0) / 1048576;
    assert.ok(total < 60, `all venues together: ${total.toFixed(1)} MB`);
  });

  it('the packs hold every listed file once, byte for byte (npm install makes them: tools/venues/packs.mjs)', () => {
    const packs = [...LIST.matchAll(/require\('[^']*assets\/venues\/packs\/([^']+)'\)/g)].map((m) => m[1]!);
    assert.deepEqual([...packs].sort(), fs.readdirSync(path.join(ASSETS, 'packs')).sort());
    const where = new Map<string, string>();
    for (const p of packs) {
      const b = fs.readFileSync(path.join(ASSETS, 'packs', p));
      const data = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
      assert.ok(packHeadSize(data) <= PACK_HEAD_BYTES, `${p}: its list needs a second read`);
      for (const [name, e] of readPackIndex(data)) {
        assert.ok(!where.has(name), `${name} is in two packs`);
        where.set(name, p);
        assert.ok(fs.readFileSync(path.join(ASSETS, name)).equals(b.subarray(e.offset, e.offset + e.bytes)), name);
        if (name.endsWith('.jpg')) assert.deepEqual({ w: e.width, h: e.height }, { w: jpegSize(name).w, h: jpegSize(name).h }, name);
      }
    }
    assert.deepEqual([...listed].filter((f) => !where.has(f)), []);
    // a venue looks only into its own pack and the shared ones
    for (const { id } of SCENES) {
      for (const b of readScene(id).data.props) {
        const p = where.get(`models/${b.m}.glb`)!;
        assert.ok(p === `${id}.bin` || p.startsWith('models-'), `${id} needs ${b.m} from ${p}`);
      }
    }
  });

  for (const { id } of SCENES) {
    it(`${id}: the scene file reads, and every model, picture and sky it names is there and readable`, () => {
      const { file, data } = readScene(id);
      assert.equal(data.id, id);
      const names = file.meshes[0]!.map((p) => p.extras.tex as string | undefined).filter((n): n is string => !!n);
      for (const n of names) assert.ok(has(`textures/${n}.jpg`) || has(`art/${n}.jpg`), `surface ${n}`);
      for (const b of data.props) {
        assert.ok(has(`models/${b.m}.glb`) && has(`models/${b.m}_c.jpg`), `model ${b.m}`);
        assert.ok(jpegSize(`models/${b.m}_c.jpg`).w <= 1024, b.m);
        const m = readGlb(`models/${b.m}.glb`);
        assert.ok(m.meshes.length >= 1 && m.meshes.length <= 2 && m.meshes[0]!.every((p) => p.position.length > 0 && p.index.length % 3 === 0 && p.color), `mesh ${b.m}`);
        const n = b.i.length / 6;
        assert.ok(Number.isInteger(n) && n > 0 && b.i.every(Number.isFinite), `places of ${b.m}`);
        assert.equal(bytesOf(b.l).length, n * 18, `light of ${b.m}`);
      }
      if (data.sky) assert.ok(has(`skies/${data.sky.name}.jpg`), `sky ${data.sky.name}`);
      const light = jpegSize(`${id}/light.jpg`);
      assert.ok(light.w <= 2048 && light.h <= 2048, `light map ${light.w}`);
      jpegSize(`${id}/env.jpg`);
      assert.equal(bytesOf(data.grid.l).length, data.grid.nx * data.grid.nz * 18);
    });

    it(`${id}: no huge triangles around the people (beside the camera their depth is too coarse for the rugs above them)`, () => {
      const { file, data } = readScene(id);
      const [x0, x1, y0, y1, z0, z1] = data.room;
      let longest = 0;
      for (const p of file.meshes[0]!) {
        const at = (i: number) => [p.position[i * 3]!, p.position[i * 3 + 1]!, p.position[i * 3 + 2]!] as const;
        for (let i = 0; i < p.index.length; i += 3) {
          for (let k = 0; k < 3; k += 1) {
            const a = at(p.index[i + k]!);
            const b = at(p.index[i + ((k + 1) % 3)]!);
            const m = [0, 1, 2].map((c) => (a[c]! + b[c]!) / 2);
            if (m[0]! >= x0 && m[0]! <= x1 && m[1]! >= y0 && m[1]! <= y1 && m[2]! >= z0 && m[2]! <= z1) longest = Math.max(longest, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
          }
        }
      }
      assert.ok(longest <= 6.05, `longest side ${longest.toFixed(1)} m`);
    });

    it(`${id}: stays within the mobile budget`, () => {
      const { file, data } = readScene(id);
      const shell = file.meshes[0]!;
      const shellTris = shell.reduce((s, p) => s + p.index.length / 3, 0);
      const far = data.props.reduce((s, b) => s + (b.i.length / 6) * readGlb(`models/${b.m}.glb`).meshes.at(-1)!.reduce((t, p) => t + p.index.length / 3, 0), 0);
      const materials = shell.length + data.props.reduce((s, b) => s + readGlb(`models/${b.m}.glb`).meshes[0]!.length, 0);
      assert.ok(shellTris < 60_000, `building ${shellTris}`);
      assert.ok(far < 280_000, `all furniture, light meshes ${far}`);
      assert.ok(materials < 110, `surfaces and models ${materials}`);
      const pictures = new Set<string>([`${id}/light.jpg`, `${id}/env.jpg`, ...data.props.flatMap((b) => [`models/${b.m}_c.jpg`, `models/${b.m}_n.jpg`]), ...shell.map((p) => p.extras.tex as string).filter(Boolean).map((t) => (has(`textures/${t}.jpg`) ? `textures/${t}.jpg` : `art/${t}.jpg`))]);
      let texels = 0;
      for (const p of pictures) {
        if (!has(p)) continue;
        const s = jpegSize(p);
        texels += s.w * s.h;
      }
      // four bytes a texel, a third more for the mipmaps
      const mb = (texels * 4 * 1.33) / 1048576;
      assert.ok(mb < 140, `pictures on the GPU ${mb.toFixed(0)} MB`);
    });
  }
});

describe('venues and the engine agree', () => {
  for (const { id, layout } of SCENES) {
    if (id !== layout.venueId) continue;
    const decor = decorFor(layout)!;

    it(`${id}: the room encloses the ground people walk on, and the light on people is known everywhere`, () => {
      const { data } = readScene(id);
      const [x0, x1, y0, y1, z0, z1] = data.room;
      const b = layout.bounds;
      assert.ok(x0 <= b.minX + 0.05 && x1 >= b.maxX - 0.05 && z0 <= -b.maxZ + 0.05 && z1 >= -b.minZ - 0.05, `room ${data.room.join()} bounds ${JSON.stringify(b)}`);
      assert.ok(y0 <= 0 && y1 >= 2.8);
      const g = data.grid;
      assert.ok(g.x <= b.minX + g.stepx && g.x + g.nx * g.stepx >= b.maxX - g.stepx, 'light grid x');
      assert.ok(g.z <= -b.maxZ + g.stepz && g.z + g.nz * g.stepz >= -b.minZ - g.stepz, 'light grid z');
    });

    it(`${id}: spawn points, seats, landmarks can all be walked to`, () => {
      const r = walk(layout);
      for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z) && r.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 0.3), `spawn ${s.x},${s.z}`);
      for (const s of layout.seats) {
        assert.ok(r.some(([x, z]) => Math.hypot(x - s.x, z - s.z) <= SEAT_REACH_FAR), `${s.id} is not reachable on foot`);
      }
      for (const p of layout.interactionPoints) assert.ok(r.some(([x, z]) => Math.hypot(x - p.x, z - p.z) <= Math.min(p.radius, 1)), `${p.id} is not reachable on foot`);
    });

    it(`${id}: sitting down and standing up end on walkable ground at every seat, on a real cushion`, () => {
      const tops = SEAT_TOPS[id]!;
      for (const seat of layout.seats) {
        const top = tops[seat.id];
        assert.ok(top !== undefined && top > 0.1 && top < 0.9, `${seat.id}: cushion at ${top}`);
        assert.equal(decor.seatTop(seat.id), top);
        const spot = seatApproaches(layout, seat)[0];
        assert.ok(spot, `${seat.id}: nowhere to stand`);
        const sat = sitDown(layout, createPlayerState('u', { x: spot.x, z: spot.z, rot: 0 }), new Set(layout.seats.filter((s) => s.id !== seat.id).map((s) => s.id)));
        assert.equal(sat?.seat.id, seat.id);
        const up = standUp(layout, sat!.state);
        assert.ok(isWalkable(layout, up.x, up.z), `${seat.id}: stands up at ${up.x},${up.z}`);
      }
    });

    it(`${id}: steps and ramps are walkable slopes, not walls`, () => {
      // two neighbouring spots people can walk between differ by less than a stair step
      const r = walk(layout);
      const heights = new Map(r.map(([x, z]) => [`${Math.round(x * 10)},${Math.round(z * 10)}`, groundHeight(decor, x, z)]));
      let worst = 0;
      let where = '';
      for (const [k, h] of heights) {
        const [x, z] = k.split(',').map(Number) as [number, number];
        for (const n of [`${x + 1},${z}`, `${x},${z + 1}`]) {
          const o = heights.get(n);
          if (o !== undefined && Math.abs(o - h) > worst) {
            worst = Math.abs(o - h);
            where = `${x / 10},${z / 10}`;
          }
        }
      }
      assert.ok(worst < 0.42, `a step of ${worst.toFixed(2)} m at ${where}`);
    });

    it(`${id}: its signs are translated`, () => assertSigns(decor));
  }
});
