import assert from 'node:assert/strict';
import test from 'node:test';

import { footprint } from '../edit.ts';
import { inside, overlap } from '../geom.ts';
import { normalizeDoc } from '../normalize.ts';
import { isDoor } from '../openings.ts';
import { plansOf, type Plan } from '../plan.ts';
import { PIECES } from '../catalog.ts';
import type { Item } from '../types.ts';
import { TEMPLATES } from '../templates/index.ts';
import { walkOf, type HomeWalk } from '../walk.ts';

/** Furniture that must not stand in other furniture; chairs go under tables, crowns and lamps reach over things. */
const big = (i: Item): boolean => {
  const p = PIECES[i.k]!;
  return p.place === 'floor' && !p.step && !p.walk && !['garden', 'plants', 'light'].includes(p.cat) && !/chair|stool/.test(i.k);
};

const STEP = 0.1;
const BODY = 0.35;
function explore(walk: HomeWalk): { reached: number; missing(plans: readonly Plan[]): string[] } {
  const seen = new Set<string>();
  const blocked = walk.layouts.map((l) => {
    const b = l.bounds;
    const nx = Math.ceil((b.maxX - b.minX) / STEP);
    const nz = Math.ceil((b.maxZ - b.minZ) / STEP);
    const g = new Uint8Array(nx * nz);
    for (const c of l.colliders) for (let i = Math.max(0, Math.ceil((c.minX - BODY - b.minX) / STEP)); i < Math.min(nx, (c.maxX + BODY - b.minX) / STEP); i++) for (let k = Math.max(0, Math.ceil((c.minZ - BODY - b.minZ) / STEP)); k < Math.min(nz, (c.maxZ + BODY - b.minZ) / STEP); k++) g[k * nx + i] = 1;
    return { b, nx, nz, g };
  });
  const s = walk.layouts[0]!.spawnPoints[0]!;
  const m = blocked[0]!;
  const todo: [number, number, number][] = [[0, Math.round((s.x - m.b.minX) / STEP), Math.round((s.z - m.b.minZ) / STEP)]];
  while (todo.length) {
    const [l, i, k] = todo.pop()!;
    const q = blocked[l]!;
    if (i < 0 || k < 0 || i >= q.nx || k >= q.nz || q.g[k * q.nx + i] || seen.has(`${l},${i},${k}`)) continue;
    seen.add(`${l},${i},${k}`);
    const up = walk.levelAfter(l, q.b.minX + i * STEP, q.b.minZ + k * STEP);
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) todo.push([up, i + di, k + dk]);
  }
  return {
    reached: seen.size,
    missing: (plans) => plans.flatMap((p) => p.rooms.filter((r) => ![...seen].some((key) => {
      const [l, i, k] = key.split(',').map(Number) as [number, number, number];
      return l === p.level && inside(r.poly, m.b.minX + i * STEP, -(m.b.minZ + k * STEP));
    })).map((r) => `${p.level}: ${r.info?.use}`)),
  };
}

for (const t of TEMPLATES) {
  test(`the ${t.id} home is complete: closed rooms, everything inside the plot, saved without loss`, () => {
    const doc = t.make();
    assert.deepEqual(normalizeDoc(JSON.parse(JSON.stringify(doc))), doc);
    assert.ok(JSON.stringify(doc).length < 90_000, `${JSON.stringify(doc).length}`);
    const plans = plansOf(doc);
    if (t.id === 'empty') return assert.equal(doc.walls.length, 0);
    for (const r of doc.rooms) assert.ok(plans[r.l]!.rooms.some((p) => p.info?.id === r.id), `${r.use} is open`);
    for (const p of plans) for (const r of p.rooms) assert.ok(r.sides.some((s) => (p.openings.get(p.sides[s]!.wall.id) ?? []).some(isDoor)), `level ${p.level}: ${r.info?.use} has no door`);
    for (const i of doc.items) for (const [x, z] of footprint(i)) assert.ok(Math.abs(x) < doc.plot.w / 2 + 4 && Math.abs(z) < doc.plot.d / 2 + 4, `${i.k} outside`);
    const inWall = doc.items.filter((i) => {
      const p = PIECES[i.k]!;
      if (p.place !== 'floor' || p.step) return false;
      const plan = plans[i.l]!;
      const room = plan.rooms.find((r) => inside(r.poly, i.x, i.z));
      return !!room && footprint(i, -0.06).some(([x, z]) => !inside(room.poly, x, z));
    });
    assert.deepEqual(inWall.map((i) => `${i.k}@${i.l} ${i.x},${i.z}`), []);
    const hits = doc.items.filter((i) => big(i) && doc.items.some((o) => o !== i && o.l === i.l && big(o) && overlap(footprint(i), footprint(o), 0.04)));
    assert.deepEqual(hits.map((i) => `${i.k}@${i.l} ${i.x},${i.z}`), []);
    const walk = walkOf(doc, plans);
    assert.ok(walk.layouts[0]!.spawnPoints.length > 2);
    assert.ok(walk.layouts.some((l) => l.seats.length > 2));
    // every room can be reached on foot from the front door, up the stairs too
    const { reached, missing } = explore(walk);
    assert.deepEqual(missing(plans), [], `${reached} steps`);
  });
}
