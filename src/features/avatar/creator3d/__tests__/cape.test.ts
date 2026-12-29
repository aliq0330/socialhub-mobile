import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { CAPE_COLS, CAPE_HELD_ROWS, CAPE_POINTS, CAPE_ROWS, capeNormals, createCapeCloth, createHeadwind, smoothCape, type CapeFrame } from '../engine/cape.ts';
import { CLOTHES } from '../engine/clothes.ts';

/** A cape on a body that stands at x, z and looks along +z: from the shoulders (1.5 m) down to 0.15 m, a little away from the back. */
function hung(x = 0, z = 0): Float32Array {
  const p = new Float32Array(CAPE_POINTS * 3);
  for (let r = 0; r < CAPE_ROWS; r += 1) {
    for (let c = 0; c < CAPE_COLS; c += 1) {
      const t = r / (CAPE_ROWS - 1);
      p.set([x + (c / (CAPE_COLS - 1) - 0.5) * (0.4 + 0.4 * t), 1.5 - 1.35 * t, z - 0.12 - 0.2 * t], (r * CAPE_COLS + c) * 3);
    }
  }
  return p;
}
const frame = (target: Float32Array, more: Partial<CapeFrame> = {}): CapeFrame => ({ target, forward: { x: 0, z: 1 }, wind: { x: 0, y: 0, z: 0 }, floor: 0, ...more });
const hem = (p: Float32Array, axis: number) => {
  let sum = 0;
  for (let c = 0; c < CAPE_COLS; c += 1) sum += p[((CAPE_ROWS - 1) * CAPE_COLS + c) * 3 + axis]!;
  return sum / CAPE_COLS;
};

describe('the cape', () => {
  it('hangs still on a body that stands still, close to where it was sewn', () => {
    const cloth = createCapeCloth(hung());
    const target = hung();
    for (let i = 0; i < 240; i += 1) cloth.update(1 / 60, frame(target));
    const before = Float32Array.from(cloth.points);
    for (let i = 0; i < 30; i += 1) cloth.update(1 / 60, frame(target));
    cloth.points.forEach((v, i) => {
      assert.ok(Math.abs(v - before[i]!) < 0.002, 'it does not come to rest');
      assert.ok(Math.abs(v - target[i]!) < 0.08, `point ${i}: ${v} for ${target[i]}`);
    });
  });
  it('stays behind a body that sets off, swings on when it stops, and the shoulders never lag', () => {
    const cloth = createCapeCloth(hung());
    let z = 0;
    let most = 0;
    for (let i = 0; i < 120; i += 1) {
      z += 3 / 60;
      const target = hung(0, z);
      cloth.update(1 / 60, frame(target));
      most = Math.max(most, hem(target, 2) - hem(cloth.points, 2));
      for (let k = 0; k < CAPE_HELD_ROWS * CAPE_COLS * 3; k += 1) assert.ok(Math.abs(cloth.points[k]! - target[k]!) < 1e-6);
    }
    assert.ok(most > 0.15, `the hem flies ${most} m behind`);
    for (let i = 0; i < 240; i += 1) cloth.update(1 / 60, frame(hung(0, z)));
    assert.ok(Math.abs(hem(cloth.points, 2) - hem(hung(0, z), 2)) < 0.08, 'it falls back');
  });
  it('the wind of a run on the spot lifts it, it never comes through the body, never stretches, and never goes under the floor', () => {
    const sewn = hung();
    const cloth = createCapeCloth(sewn);
    const target = hung();
    for (let i = 0; i < 400; i += 1) {
      const gust = i < 200 ? -4 : 6; // first from the front, then from behind
      cloth.update(1 / 60, frame(target, { wind: { x: Math.sin(i / 9) * 2, y: 0, z: gust } }));
      for (let v = 0; v < CAPE_POINTS; v += 1) {
        assert.ok(cloth.points[v * 3 + 2]! < target[v * 3 + 2]! + 0.12, 'the cape is in front of the back');
        assert.ok(cloth.points[v * 3 + 1]! >= -1e-6);
        if (v >= CAPE_COLS) {
          const d = (p: Float32Array) => Math.hypot(...[0, 1, 2].map((k) => p[v * 3 + k]! - p[(v - CAPE_COLS) * 3 + k]!));
          assert.ok(d(cloth.points) < d(sewn) * 1.35, `thread ${v}: ${d(cloth.points)} of ${d(sewn)}`);
        }
      }
      if (i === 199) assert.ok(hem(cloth.points, 2) < hem(target, 2) - 0.2, 'the headwind does not lift it');
    }
  });
  it('slides over a leg that kicks back', () => {
    const cloth = createCapeCloth(hung());
    const target = hung();
    const limbs = new Float32Array([0, 0.5, -0.1, 0, 0.45, -0.5, 0.09]);
    for (let i = 0; i < 60; i += 1) cloth.update(1 / 60, frame(target, { limbs }));
    const middle = Math.floor(CAPE_COLS / 2);
    const back = Math.min(...Array.from({ length: CAPE_ROWS }, (_, r) => cloth.points[(r * CAPE_COLS + middle) * 3 + 2]!));
    assert.ok(back < -0.45, `the cloth goes round the heel (${back})`);
  });
  it('a pause, a jump of the body or a broken number starts it anew instead of throwing it about', () => {
    for (const [dt, target] of [[2, hung(1)], [1 / 60, hung(5, 5)], [Number.NaN, hung()]] as const) {
      const cloth = createCapeCloth(hung());
      cloth.update(1 / 60, frame(hung()));
      cloth.update(1 / 60, frame(hung()));
      cloth.update(dt, frame(target));
      assert.deepEqual([...cloth.points], [...target]);
    }
  });
  it('moves alike at 30 and at 120 frames a second', () => {
    const end = (fps: number) => {
      const cloth = createCapeCloth(hung());
      for (let i = 0; i <= 2 * fps; i += 1) cloth.update(1 / fps, frame(hung(0, (i / fps) * 2)));
      return hem(cloth.points, 2);
    };
    assert.ok(Math.abs(end(30) - end(120)) < 0.08, `${end(30)} ${end(120)}`);
  });
  it('the headwind is the ground that passes: from a foot that slides back on the spot, none from a foot that stands', () => {
    const run = createHeadwind();
    const walk = createHeadwind();
    let a = { x: 0, y: 0, z: 0 };
    let b = a;
    for (let i = 0; i < 90; i += 1) {
      a = run(1 / 60, [{ x: 0, y: 0.05, z: -i * 0.05 }, { x: 0, y: 0.4, z: i }], 0, 0);
      b = walk(1 / 60, [{ x: 0, y: 0.05, z: 0 }, { x: 0, y: 0.4, z: i }], 0, 0);
    }
    assert.ok(a.z < -2.5 && a.z > -3.5, `${a.z}`);
    assert.ok(Math.abs(b.z) < 0.3);
  });
  it('smoothing leaves an even swing as it is, and the normals of a hanging cape look back', () => {
    const offset = new Float32Array(CAPE_POINTS * 3);
    for (let v = 0; v < CAPE_POINTS; v += 1) offset[v * 3 + 2] = Math.max(0, Math.floor(v / CAPE_COLS) - 1) * -0.05;
    const was = Float32Array.from(offset);
    smoothCape(offset, new Float32Array(offset.length));
    offset.forEach((v, i) => assert.ok(Math.abs(v - was[i]!) < 0.013));
    const n = new Float32Array(CAPE_POINTS * 3);
    capeNormals(hung(), n);
    for (let v = 0; v < CAPE_POINTS; v += 1) assert.ok(Math.abs(n[v * 3 + 2]!) > 0.9);
  });
});

describe('the polished costumes (tools/avatars/polish)', () => {
  const folder = join(import.meta.dirname, '..', '..', '..', '..', '..', 'assets', 'avatars', 'clothes');
  const caped = ['female_top_black_knight', 'female_top_elf', 'female_top_princess', 'female_top_queen', 'female_top_spartan', 'female_top_witch', 'male_top_black_knight', 'male_top_king', 'male_top_royal_guard', 'male_top_spartan'];
  it('every caped costume knows the place of its cloth on the cape, over the whole net; nothing else has a cape', () => {
    const found: string[] = [];
    for (const { id } of CLOTHES.filter((c) => !c.dyeOf && existsSync(join(folder, `${c.id}.glb`)))) {
      const data = readFileSync(join(folder, `${id}.glb`));
      const length = data.readUInt32LE(12);
      const doc = JSON.parse(data.toString('utf8', 20, 20 + length)) as {
        accessors: Array<{ bufferView: number; count: number }>;
        bufferViews: Array<{ byteOffset?: number; byteStride?: number }>;
        meshes: Array<{ primitives: Array<{ attributes: Record<string, number> }> }>;
      };
      const at = doc.meshes[0]!.primitives[0]!.attributes._SURFACE;
      if (at === undefined) continue;
      const a = doc.accessors[at]!;
      const view = doc.bufferViews[a.bufferView]!;
      const points = new Set<number>();
      for (let i = 0; i < a.count; i += 1) {
        const o = 28 + length + (view.byteOffset ?? 0) + i * (view.byteStride ?? 4);
        const w = data[o + 3]! / 255;
        if (w > 0) points.add(Math.round(w * (CAPE_ROWS - 1)) * CAPE_COLS + Math.round((data[o + 2]! / 255) * (CAPE_COLS - 1)));
      }
      if (!points.size) continue;
      assert.equal(points.size, CAPE_POINTS, id);
      found.push(id);
    }
    assert.deepEqual(found.sort(), caped);
  });
});
