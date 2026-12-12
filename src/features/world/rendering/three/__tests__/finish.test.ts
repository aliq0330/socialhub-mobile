import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as THREE from 'three';

import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { buildDecor } from '../buildDecor.ts';
import { SOFT_SHAPES, decorFor } from '../decor/index.ts';
import { SURFACE_IDS, finishMaterial, paintGeometry } from '../finish.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'cafe')!;
const decor = decorFor(layout)!;

describe('finish: the café has surfaces, not only flat colours', () => {
  it('describes the room it is drawn in', () => {
    const f = decor.finish!;
    assert.ok(f, 'the café has a finish');
    const b = layout.bounds;
    assert.equal(f.half[0], (b.maxX - b.minX) / 2);
    assert.equal(f.half[1], (b.maxZ - b.minZ) / 2);
    assert.equal(f.height, decor.wallHeight);
    assert.ok(f.ao > 0 && f.ao <= 1);
    assert.ok(f.sheen.amount >= 0 && f.sheen.amount <= 0.5, 'a sheen that stays a hint');
    assert.match(f.sheen.color, /^#[0-9a-fA-F]{6}$/);
  });

  it('gives wood, tile, plaster, fabric and brick to the parts that are made of them, and nothing to glass, light or paint', () => {
    const kinds = new Set(decor.parts.map((p) => p.surface).filter(Boolean));
    for (const k of Object.keys(SURFACE_IDS)) assert.ok(kinds.has(k as keyof typeof SURFACE_IDS), `some part is ${k}`);
    for (const p of decor.parts) {
      if (p.unlit || p.sway || SOFT_SHAPES.includes(p.shape)) assert.equal(p.surface, undefined, `${p.shape} at ${p.x},${p.z} is not a solid lit part`);
    }
    const planks = decor.parts.filter((p) => p.shape === 'box' && p.size[0] === 0.5 && p.size[1] === 0.03);
    assert.ok(planks.length > 100 && planks.every((p) => p.surface === 'wood'), 'every floor plank is wood');
    const tiles = decor.parts.filter((p) => p.shape === 'box' && p.size[0] === 0.5 && p.size[1] === 0.012 && p.size[2] === 0.5);
    assert.ok(tiles.length === 72 && tiles.every((p) => p.surface === 'tile'), 'every tile is tile');
  });

  it('the tile grid starts where the tile boxes do, so grout falls on their seams', () => {
    const [ox, oz] = decor.finish!.tileOrigin;
    const tiles = decor.parts.filter((p) => p.surface === 'tile');
    for (const t of tiles) {
      const gx = (t.x - 0.25 - ox) / 0.5;
      const gz = (t.z - 0.25 - oz) / 0.5;
      assert.ok(Math.abs(gx - Math.round(gx)) < 1e-6 && Math.abs(gz - Math.round(gz)) < 1e-6, `tile at ${t.x},${t.z} is on the grid`);
    }
  });
});

describe('finish: how it reaches the GPU', () => {
  it('the hall\'s lit meshes carry a material id per vertex and use the finish material; the unlit ones do not', () => {
    const owned: THREE.BufferGeometry[] = [];
    const built = buildDecor(decor, owned);
    const material = finishMaterial(decor.venueId, decor.finish!);
    let litMeshes = 0;
    for (const group of Object.values(built.groups)) {
      group!.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (mesh.material === material) {
          litMeshes += 1;
          const attr = mesh.geometry.getAttribute('aSurf');
          assert.ok(attr, 'aSurf on a finish mesh');
          assert.equal(attr.count, mesh.geometry.getAttribute('position').count);
          for (let i = 0; i < attr.count; i += 1) assert.ok(attr.getX(i) >= 0 && attr.getX(i) <= 5);
        }
      });
    }
    assert.ok(litMeshes >= 2, `lit meshes use it: ${litMeshes}`);
    for (const g of owned) g.dispose();
  });

  it('the hall keeps its draw budget: the finish adds no mesh', () => {
    const count = (d: typeof decor) => {
      const built = buildDecor(d, []);
      let meshes = 0;
      for (const g of Object.values(built.groups)) g!.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes += 1; });
      return meshes;
    };
    const { finish: _finish, ...plain } = decor;
    assert.equal(count(decor), count(plain as typeof decor));
  });

  it('a venue without a finish is drawn exactly as before: no material id, the plain vertex-colour material', () => {
    const other = decorFor(BUILT_IN_LAYOUTS.find((l) => l.venueId === 'restaurant')!)!;
    assert.equal(other.finish, undefined);
    const built = buildDecor(other, []);
    for (const group of Object.values(built.groups)) {
      group!.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) assert.equal(mesh.geometry.getAttribute('aSurf'), undefined);
      });
    }
  });

  it('one material per venue, and its shader patch finds every place in three\'s lambert shader it has to change', () => {
    const m = finishMaterial(decor.venueId, decor.finish!);
    assert.equal(finishMaterial(decor.venueId, decor.finish!), m);
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    const before = { v: shader.vertexShader, f: shader.fragmentShader };
    m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    assert.notEqual(shader.vertexShader, before.v);
    assert.notEqual(shader.fragmentShader, before.f);
    for (const needle of ['vFinWN = objectNormal', 'vFinWP = (modelMatrix', 'vSurf = aSurf']) assert.ok(shader.vertexShader.includes(needle), needle);
    for (const needle of ['finTone(', 'finOcclusion(', 'finSheen', 'uFinSheen.rgb']) assert.ok(shader.fragmentShader.includes(needle), needle);
    for (const u of ['uFinRoom', 'uFinTile', 'uFinSheen']) assert.ok(u in shader.uniforms, u);
  });

  it('paintGeometry colours a geometry and gives it one material id', () => {
    const g = paintGeometry(new THREE.BoxGeometry(1, 1, 1), '#FF0000', 'plaster');
    const color = g.getAttribute('color');
    const surf = g.getAttribute('aSurf');
    assert.equal(color.count, g.getAttribute('position').count);
    assert.deepEqual([color.getX(0), color.getY(0), color.getZ(0)], [1, 0, 0]);
    assert.equal(surf.getX(0), SURFACE_IDS.plaster);
    g.dispose();
  });
});
