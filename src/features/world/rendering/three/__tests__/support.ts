import assert from 'node:assert/strict';

import { setActiveLanguage } from '../../../../../core/i18n/translate.ts';
import { isWalkable } from '../../../engine/layout.ts';
import type { WorldLayout } from '../../../engine/types.ts';
import { buildDecor } from '../buildDecor.ts';
import { groundHeight, signText, SOFT_SHAPES, type VenueDecor } from '../decor/index.ts';

/** Every point of the layout that can be walked to from the first spawn point (a grid search, `step` metres). */
export function walkableFromSpawn(layout: WorldLayout, step = 0.1): Array<[number, number]> {
  const b = layout.bounds;
  const cols = Math.round((b.maxX - b.minX) / step);
  const rows = Math.round((b.maxZ - b.minZ) / step);
  const seen = new Uint8Array((cols + 2) * (rows + 2));
  const spawn = layout.spawnPoints[0]!;
  const key = (x: number, z: number) => Math.round((z - b.minZ) / step) * cols + Math.round((x - b.minX) / step);
  const queue: Array<[number, number]> = [[spawn.x, spawn.z]];
  seen[key(spawn.x, spawn.z)] = 1;
  for (let i = 0; i < queue.length; i += 1) {
    const [x, z] = queue[i]!;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < b.minX || nx > b.maxX || nz < b.minZ || nz > b.maxZ) continue;
      const k = key(nx, nz);
      if (seen[k] || !isWalkable(layout, nx, nz)) continue;
      seen[k] = 1;
      queue.push([nx, nz]);
    }
  }
  return queue;
}


/** Checks every dressed venue has to pass (shared by the courtroom and the cinema hall tests). */
export function assertWellFormed(layout: WorldLayout, decor: VenueDecor, minParts: number): void {
  const b = layout.bounds;
  assert.ok(decor.parts.length > minParts, `a rich scene: ${decor.parts.length}`);
  assert.ok(decor.parts.length < 3000, String(decor.parts.length));
  for (const p of decor.parts) {
    for (const n of [p.x, p.y, p.z, ...p.size]) assert.ok(Number.isFinite(n), `${p.shape} ${JSON.stringify(p)}`);
    assert.match(p.color, /^#[0-9a-fA-F]{6}$/);
    assert.ok(p.x > b.minX - 0.6 && p.x < b.maxX + 0.6 && p.z > b.minZ - 0.6 && p.z < b.maxZ + 0.6, `${p.shape} at ${p.x},${p.z}`);
    assert.ok(p.y >= -0.05 && p.y <= decor.wallHeight + 0.5, `${p.shape} at height ${p.y}`);
  }
  const kind = (p: (typeof decor.parts)[number]) => (p.shape === 'blob' || p.shape === 'pad' ? 'shade' : p.shape === 'glow' || p.shape === 'shaft' ? 'glow' : p.unlit ? 'unlit' : p.sway ? 'wind' : 'lit');
  const groups = new Set(decor.parts.map((p) => `${p.group ?? 'static'}/${kind(p)}`));
  assert.ok(groups.size <= 20, `draw groups: ${[...groups].join(', ')}`);
  for (const p of decor.parts.filter((x) => SOFT_SHAPES.includes(x.shape))) {
    const strength = p.shape === 'shaft' ? p.size[3]! : p.shape === 'blob' ? p.size[1]! : p.size[2]!;
    assert.ok(strength > 0 && strength <= 1, `${p.shape} strength ${strength}`);
  }
  for (const s of layout.seats) {
    assert.ok(decor.parts.some((p) => p.shape === 'blob' && Math.abs(p.x - s.x) < 0.1 && Math.abs(p.z - s.z) < 0.1), `a shadow under ${s.id}`);
    const gy = groundHeight(decor, s.x, s.z);
    // the board of the seat: a 0.5 m box, or a round stool top (a cylinder 0.05 m thick)
    const board = decor.parts.find((p) => ((p.shape === 'box' && p.size[0] === 0.5 && p.size[1] === 0.05) || (p.shape === 'cyl' && p.size[2] === 0.05 && p.size[0] >= 0.2)) && Math.abs(p.x - s.x) < 0.01 && Math.abs(p.z - s.z) < 0.01 && Math.abs(p.y - (gy + 0.42)) < 0.01);
    if (!board) throw new Error(`a chair seat board at ${s.id}`);
    assert.ok(Math.abs(board.y - (gy + 0.42)) < 0.01, `${s.id}: seat board at ${board.y}`);
  }
}

export function assertSigns(decor: VenueDecor, count: number): void {
  assert.equal(decor.signs.length, count);
  for (const sign of decor.signs) {
    const words = (['tr', 'en'] as const).map((lang) => {
      setActiveLanguage(lang);
      return signText(sign.id);
    });
    setActiveLanguage('tr');
    assert.ok(words.every((w) => w.length > 1 && !w.includes('venueSigns')), `${sign.id}: ${words.join(' / ')}`);
    assert.ok(sign.within > 5);
  }
  assert.equal(new Set(decor.signs.map((s) => s.id)).size, decor.signs.length);
}

export function assertBuildsIntoFewMeshes(decor: VenueDecor): void {
  const owned: import('three').BufferGeometry[] = [];
  const built = buildDecor(decor, owned);
  let meshes = 0;
  for (const group of Object.values(built.groups)) meshes += group!.children.length;
  assert.ok(meshes <= 22, `${meshes} meshes`);
  for (const g of owned) g.dispose();
}
