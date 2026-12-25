import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

import { VEHICLES } from '../../engine/vehicles.ts';

const ROOT = new URL('../../../../../../../assets/racing/', import.meta.url);
const file = (path: string) => new URL(path, ROOT);
const TABLE = readFileSync(new URL('../assetFiles.ts', import.meta.url), 'utf8');

interface Gltf {
  nodes: { name?: string; mesh?: number }[];
  meshes: { primitives: { indices: number; attributes: Record<string, number> }[] }[];
  accessors: { count: number; min?: number[]; max?: number[] }[];
}
function glb(path: string): Gltf {
  const b = readFileSync(file(path));
  assert.equal(b.toString('latin1', 0, 4), 'glTF', path);
  return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as Gltf;
}
const triangles = (g: Gltf, node: string): number => {
  const n = g.nodes.find((x) => x.name === node);
  assert.ok(n && n.mesh !== undefined, `node ${node}`);
  return g.meshes[n.mesh]!.primitives.reduce((s, p) => s + g.accessors[p.indices]!.count / 3, 0);
};
/** Width and height of a JPEG or PNG. */
function size(path: string): [number, number] {
  const b = readFileSync(file(path));
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  let i = 2;
  while (i < b.length) {
    const m = b[i + 1]!;
    if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`no size in ${path}`);
}

describe('racing models and pictures', () => {
  it('every file named in assetFiles.ts exists', () => {
    const names = [...TABLE.matchAll(/'((?:cars|world)\/[\w.]+)'/g)].map((m) => m[1]!);
    assert.ok(names.length > 60, `${names.length} files`);
    for (const n of names) assert.ok(existsSync(file(n)), n);
  });

  for (const v of VEHICLES) {
    it(`${v.id}: complete, inside its budget and as big as the physics thinks`, () => {
      const g = glb(`cars/${v.id}.glb`);
      assert.ok(triangles(g, 'body') <= 18000);
      assert.ok(triangles(g, 'body_lod') <= 5600);
      for (const n of ['well', 'wheel_front', 'wheel_rear', 'brake_front', 'brake_rear']) assert.ok(triangles(g, n) > 0, n);
      const body = g.meshes[g.nodes.find((n) => n.name === 'body')!.mesh!]!.primitives[0]!;
      const p = g.accessors[body.attributes.POSITION!]!;
      const long = p.max![2]! - p.min![2]!,
        wide = p.max![0]! - p.min![0]!;
      assert.ok(Math.abs(long - v.shape.length) < 0.7, `length ${long}`);
      assert.ok(wide > 1.6 && wide < 2.4, `width ${wide}`);
      assert.deepEqual(size(`cars/${v.id}_c.jpg`), [2048, 2048]);
      for (const s of ['_s.jpg', '_m.png', '_n.jpg']) assert.deepEqual(size(`cars/${v.id}${s}`), [1024, 1024], s);
      assert.ok(existsSync(file(`cars/${v.id}.webp`)), 'menu picture');
      assert.ok(TABLE.includes(`cars/${v.id}.glb`), 'in the table');
    });
  }

  it('reflection maps have the size the shader expects', () => {
    for (const k of ['city', 'neo', 'coast', 'forest', 'canyon', 'desert']) assert.deepEqual(size(`world/${k}_env.jpg`), [768, 1024]);
  });

  it('a world has everything it names: models with a far version, streets with people, and a triangle budget', () => {
    for (const k of ['city', 'neo', 'coast', 'forest', 'canyon', 'desert']) {
      const g = glb(`world/${k}.glb`);
      const near = g.nodes.filter((n) => n.name && !n.name.endsWith('.1') && n.mesh !== undefined).map((n) => n.name!);
      assert.ok(near.length >= 20, `${k}: ${near.length} models`);
      for (const n of near) {
        if (n === 'tv' || triangles(g, n) <= 1100) continue; // small enough as it is: people, furniture
        assert.ok(g.nodes.some((x) => x.name === `${n}.1`), `${k}: ${n} has no far version`);
        assert.ok(triangles(g, `${n}.1`) <= triangles(g, n), n);
        assert.ok(triangles(g, n) <= 9000, `${k}: ${n} ${triangles(g, n)} triangles`);
      }
      assert.ok(near.some((n) => /^walk\d/.test(n)) && near.some((n) => /^idle\d/.test(n)), `${k}: people`);
    }
  });

  it('no single file is too big to download on a phone', () => {
    const names = [...TABLE.matchAll(/'((?:cars|world)\/[\w.]+)'/g)].map((m) => m[1]!);
    for (const n of names) assert.ok(statSync(file(n)).size < 2.8e6, `${n} ${statSync(file(n)).size}`);
  });
});
