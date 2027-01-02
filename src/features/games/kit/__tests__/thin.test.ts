import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { fewerStrips, thinFigure, thinGeometry } from '../stage/thin.ts';
import { together } from '../stage/together.ts';

/** Sides of triangles that only one triangle has, points compared by their place: an open side in a closed body is a tear. */
function openSides(g: THREE.BufferGeometry): number {
  const p = g.attributes.position!;
  const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join();
  const sides = new Map<string, number>();
  const index = g.index!.array;
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k += 1) {
    const s = [key(index[i + k]!), key(index[i + ((k + 1) % 3)]!)].sort().join('|');
    sides.set(s, (sides.get(s) ?? 0) + 1);
  }
  return [...sides.values()].filter((n) => n === 1).length;
}
const reach = (g: THREE.BufferGeometry): number[] => { const p = g.attributes.position!; return Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getY(i), p.getZ(i))); };

describe('thin figures', () => {
  it('draws every third strip of a beard whole, with the points of the full one', () => {
    // nine loose strips of two to six rows
    const index: number[] = [];
    let at = 0;
    const rows = [2, 6, 3, 4, 2, 2, 5, 3, 6];
    for (const n of rows) {
      for (let r = 0; r < n - 1; r += 1) { const q = at + r * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      at += n * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at * 3).map(() => Math.random()), 3));
    g.setIndex(index);
    const few = fewerStrips(g, 3);
    assert.equal(few.index!.count, ([0, 3, 6] as const).reduce((n, i) => n + (rows[i]! - 1) * 6, 0));
    assert.equal(few.attributes.position, g.attributes.position);

    const root = new THREE.Group();
    const bone = new THREE.Bone();
    const beard = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial());
    beard.name = 'Beard';
    root.add(bone, beard);
    beard.bind(new THREE.Skeleton([bone]));
    const thin = thinFigure(root, 0.02, 0.01);
    thin.show(true);
    assert.equal(beard.visible, false);
    assert.equal(thin.triangles, few.index!.count / 3);
    thin.dispose();
    assert.equal(root.children.length, 2);
  });

  // a ball has a seam in its picture from pole to pole, like an arm
  const ball = new THREE.SphereGeometry(0.1, 48, 32);

  it('leaves out most triangles and never tears at a seam of the picture', () => {
    const thin = thinGeometry(ball, 0.03, -1);
    assert.ok(thin.index!.count < ball.index!.count * 0.35);
    assert.equal(openSides(thin), 0);
  });

  it('keeps both sides of a seam in the picture', () => {
    const thin = thinGeometry(ball, 0.03, -1);
    const uv = thin.attributes.uv!;
    const index = thin.index!.array;
    for (let i = 0; i < index.length; i += 3) {
      const u = [0, 1, 2].map((k) => uv.getX(index[i + k]!));
      const v = [0, 1, 2].map((k) => uv.getY(index[i + k]!));
      if (v.some((x) => x < 0.15 || x > 0.85)) continue; // the poles
      assert.ok(Math.max(...u) - Math.min(...u) < 0.5, 'no triangle runs across the whole picture');
    }
  });

  it('keeps the skin under the cloth: 9 mm apart stay apart', () => {
    const skin = thinGeometry(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 40, 40, true), 0.026, -1);
    const cloth = thinGeometry(new THREE.CylinderGeometry(0.069, 0.069, 0.5, 40, 40, true), 0.026, 1);
    const flat = (g: THREE.BufferGeometry) => { const p = g.attributes.position!; const at = g.index!.array; const out: number[] = []; for (let i = 0; i < at.length; i += 3) out.push(Math.hypot((p.getX(at[i]!) + p.getX(at[i + 1]!) + p.getX(at[i + 2]!)) / 3, (p.getZ(at[i]!) + p.getZ(at[i + 1]!) + p.getZ(at[i + 2]!)) / 3)); return out; };
    assert.ok(Math.min(...flat(cloth)) > Math.max(...flat(skin)), 'the middle of every triangle of the cloth lies outside');
  });

  it('keeps an open hem straight', () => {
    const thin = thinGeometry(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 60, 60, true), 0.03, 1);
    const p = thin.attributes.position!;
    const low = Array.from({ length: p.count }, (_, i) => p.getY(i)).filter((y) => y < -0.235);
    assert.ok(low.length > 8 && low.every((y) => Math.abs(y + 0.25) < 1e-4));
  });

  it('keeps the two sides of something thin apart', () => {
    const finger = thinGeometry(new THREE.CapsuleGeometry(0.008, 0.06, 6, 12), 0.026, -1);
    assert.ok(finger.index!.count > 0);
    assert.ok(Math.max(...reach(finger)) > 0.03);
  });

  it('works a shared piece out once and lets go of it with the last figure', () => {
    const figure = () => {
      const g = ball.clone();
      const n = g.attributes.position!.count;
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n * 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).fill(0.25), 4));
      const bone = new THREE.Bone();
      const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial());
      mesh.name = 'Garment:shirt';
      mesh.add(bone); mesh.bind(new THREE.Skeleton([bone]));
      const root = new THREE.Group(); root.add(mesh);
      return { root, thin: thinFigure(root, 0.03, 0.01) };
    };
    const [a, b] = [figure(), figure()];
    const of = (f: { root: THREE.Object3D }) => f.root.children.find((o) => o.name.endsWith(':thin')) as THREE.SkinnedMesh;
    const geometry = of(a).geometry;
    assert.equal(geometry, of(b).geometry);
    let gone = 0;
    geometry.addEventListener('dispose', () => { gone += 1; });
    a.thin.show(true);
    assert.deepEqual([of(a).visible, a.root.children[0]!.visible, of(b).visible], [true, false, false]);
    a.thin.dispose(); a.thin.dispose();
    assert.equal(gone, 0);
    b.thin.dispose();
    assert.equal(gone, 1);
  });
});

describe('waiting for everybody behind the loading screen', () => {
  it('waits for all, but not for ever, and not for somebody who cannot be loaded', async () => {
    let done = false;
    await together(Promise.resolve(), new Promise<void>((r) => { setTimeout(() => { done = true; r(); }, 15); }), 1000);
    assert.ok(done);
    const from = Date.now();
    await together(Promise.resolve(), new Promise<void>(() => {}), 30);
    assert.ok(Date.now() - from < 500);
    await together(Promise.resolve(), Promise.reject(new Error('x')), 1000);
  });
});
