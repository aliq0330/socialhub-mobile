import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { CORNERS, cornerOf, inCorner, oneFigure, rollOut } from '../figure/oneFigure.ts';

const studio = { strength: { value: 1 }, env: '' };
/** A figure of two bones: skin, a head without a picture of its own, a shirt whose picture lies one tile further, hair in strands, and a cape. */
function person() {
  const root = new THREE.Group();
  const bones = [new THREE.Bone(), new THREE.Bone()];
  bones[1]!.name = 'mixamorigLeftHand';
  bones[0]!.add(bones[1]!);
  root.add(bones[0]!);
  const skeleton = new THREE.Skeleton(bones);
  const part = (name: string, y: number, key: string, change?: (g: THREE.BufferGeometry) => void) => {
    const g = new THREE.SphereGeometry(0.12, 24, 16).translate(0, y, 0);
    const n = g.getAttribute('position').count;
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
    change?.(g);
    const m = new THREE.MeshStandardMaterial({ color: '#808080' });
    m.customProgramCacheKey = () => key;
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.name = name;
    root.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    return mesh;
  };
  const skin = part('Body', 1, 'avatar-body');
  const head = part('Head:male', 1.7, 'avatar-head', (g) => { g.deleteAttribute('uv'); g.setAttribute('aRest', g.getAttribute('position').clone()); });
  const shirt = part('Garment:male_top_x', 1.2, 'avatar-cloth', (g) => { const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * 0.9 + 1.05); });
  const hair = part('Garment:male_hair_x', 1.75, 'avatar-hair', (g) => {
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, uv.getX(i) * 6 - 3);
    g.setAttribute('_hair', new THREE.BufferAttribute(new Float32Array(uv.count * 4).fill(0.5), 4));
  });
  (hair.material as THREE.Material).userData.hair = { uHairRoot: { value: new THREE.Color(1, 0, 0) }, uHairTip: { value: new THREE.Color(1, 0, 0) } };
  const cape = part('Garment:male_bottom_cape', 0.9, 'avatar-cape');
  return { root, skin, head, shirt, hair, cape };
}
const options = { cell: 0.03, fine: 0.015, size: 512 };

describe('a dressed figure as one mesh', () => {
  it('knows its parts, and leaves moving cloth alone', () => {
    const p = person();
    assert.deepEqual([p.skin, p.head, p.shirt, p.hair, p.cape].map(cornerOf), ['body', 'head', 'top', 'strands', null]);
  });

  it('keeps every part in its own corner of the picture', () => {
    const all = Object.entries(CORNERS);
    for (const [a, [x, y, w, h]] of all) for (const [b, [x2, y2, w2, h2]] of all) if (a < b) assert.ok(x >= x2 + w2 || x2 >= x + w || y >= y2 + h2 || y2 >= y + h, `${a} over ${b}`);
    for (const [u, v] of [[0, 0], [1, 1], [-3, 9]] as const) {
      const [x, y] = inCorner('shoes', u, v);
      assert.ok(x > 0.5 && x < 0.75 && y > 0.5 && y < 0.75);
    }
  });

  it('rolls a head out with the face in the middle', () => {
    assert.deepEqual(rollOut(0, 1.7, 0.1, 1.6, 1.8).map((v) => Math.round(v * 1000) / 1000), [0.5, 0.5]);
    assert.ok(rollOut(-0.05, 1.7, 0.05, 1.6, 1.8)[0] < 0.5 && rollOut(0.05, 1.7, 0.05, 1.6, 1.8)[0] > 0.5);
  });

  it('puts all parts into one list of triangles, in the same skeleton', () => {
    const p = person();
    const one = oneFigure(p.root, studio, options)!;
    assert.deepEqual(new Set(one.parts), new Set([p.skin, p.head, p.shirt, p.hair]));
    assert.equal(one.mesh.skeleton, p.skin.skeleton);
    const g = one.mesh.geometry;
    const n = g.getAttribute('position').count;
    for (const name of ['normal', 'uv', 'color', 'aMade', 'skinIndex', 'skinWeight']) assert.equal(g.getAttribute(name).count, n, name);
    assert.ok(g.index!.count / 3 < 4 * 24 * 16 * 2);
    assert.ok([...g.index!.array].every((i) => i < n));
    const w = g.getAttribute('skinWeight');
    for (let i = 0; i < n; i += 1) assert.equal(w.getX(i), 1);
    // no triangle reaches from one corner into another
    const uv = g.getAttribute('uv');
    const cornerAt = (i: number) => Object.entries(CORNERS).find(([, [x, y, a, b]]) => uv.getX(i) >= x && uv.getX(i) <= x + a && uv.getY(i) >= y && uv.getY(i) <= y + b)?.[0];
    const seen = new Set<string>();
    for (let i = 0; i < g.index!.count; i += 3) {
      const c = [0, 1, 2].map((k) => cornerAt(g.index!.getX(i + k)));
      assert.ok(c[0] && c[0] === c[1] && c[1] === c[2]);
      seen.add(c[0]!);
    }
    assert.deepEqual([...seen].sort(), ['body', 'head', 'strands', 'top']);
    one.dispose();
    assert.equal(one.mesh.parent, null);
  });

  it('takes the colours of the hair into the points, and the game may move them', () => {
    const p = person();
    const one = oneFigure(p.root, studio, { ...options, shape: (name, v) => { if (name.includes('_hair_')) v.y = 5; } })!;
    const [pos, color] = [one.mesh.geometry.getAttribute('position'), one.mesh.geometry.getAttribute('color')];
    let locks = 0;
    for (let i = 0; i < pos.count; i += 1) if (pos.getY(i) === 5) { locks += 1; assert.ok(color.getX(i) > 0.5 && color.getY(i) === 0); } else assert.equal(color.getY(i), 1);
    assert.ok(locks > 20);
  });
});
