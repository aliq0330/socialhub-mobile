import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { WEDDING_DAIS } from '../../../engine/layouts/weddingHall.ts';
import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { sitDown, standUp, createPlayerState } from '../../../engine/movement.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { buildSceneSpec } from '../sceneSpec.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'wedding-registry-office')!;

describe('wedding registry office: layout', () => {
  it('is a valid layout with 35 seats: 30 guests, 2 partners, 2 witnesses, 1 registrar', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.equal(layout.seats.length, 35);
    const count = (prefix: string) => layout.seats.filter((s) => s.id.startsWith(prefix)).length;
    assert.equal(count('guest-'), 30);
    assert.equal(count('partner-'), 2);
    assert.equal(count('witness-'), 2);
    assert.equal(count('registrar'), 1);
    assert.equal(new Set(layout.seats.map((s) => s.id)).size, 35);
  });

  it('keeps the capacity the venue had (25 by default, 60 at most)', () => {
    assert.deepEqual(layout.capacity, { default: 25, max: 60 });
  });

  it('no seat sits inside a solid piece, and every spawn point is walkable', () => {
    for (const s of layout.seats) assert.ok(isWalkable(layout, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every seat can be walked to from the entrance (the dais is entered over its front ramp)', () => {
    const step = 0.2;
    const b = layout.bounds;
    const cols = Math.round((b.maxX - b.minX) / step);
    const rows = Math.round((b.maxZ - b.minZ) / step);
    const seen = new Uint8Array(cols * rows);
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
    for (const seat of layout.seats) {
      const near = queue.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0);
      assert.ok(near, `${seat.id} is not reachable on foot`);
    }
  });

  it('sitting down and standing up work on the dais seats too (the registrar is not stood up inside the desk)', () => {
    for (const id of ['registrar', 'witness-1', 'witness-2', 'partner-1', 'guest-3-4']) {
      const seat = layout.seats.find((s) => s.id === id)!;
      const near = createPlayerState('u', { x: seat.x, z: seat.z - 0.5, rot: 0 });
      const sat = sitDown(layout, near, new Set());
      assert.ok(sat, id);
      assert.equal(sat.seat.id, id);
      const up = standUp(layout, sat.state);
      assert.ok(isWalkable(layout, up.x, up.z), `${id}: stands up on walkable ground`);
    }
  });
});

describe('wedding registry office: dais', () => {
  it('is 0 on the floor, rises along the ramp and is 0.2 m on the dais', () => {
    const decor = decorFor(layout)!;
    assert.equal(groundHeight(decor, 0, 0), 0);
    assert.equal(groundHeight(decor, 0, WEDDING_DAIS.rect.minZ - WEDDING_DAIS.ramp - 0.01), 0);
    const a = groundHeight(decor, 0, WEDDING_DAIS.rect.minZ - 0.4);
    const b = groundHeight(decor, 0, WEDDING_DAIS.rect.minZ - 0.2);
    assert.ok(a > 0 && b > a && b < WEDDING_DAIS.height);
    assert.equal(groundHeight(decor, 0, 9), WEDDING_DAIS.height);
    assert.equal(groundHeight(decor, 6, 9), 0, 'beside the dais is still floor');
    assert.equal(groundHeight(null, 0, 9), 0, 'a venue without decoration is flat');
  });

  it('the witnesses and the registrar sit on the dais, the guests and partners on the floor', () => {
    const decor = decorFor(layout)!;
    for (const s of layout.seats) {
      const onDais = s.id === 'registrar' || s.id.startsWith('witness-');
      assert.equal(groundHeight(decor, s.x, s.z), onDais ? WEDDING_DAIS.height : 0, s.id);
    }
  });
});

describe('wedding registry office: decoration', () => {
  const decor = decorFor(layout)!;

  it('exists only for this venue', () => {
    assert.ok(decor);
    for (const l of BUILT_IN_LAYOUTS) if (l.venueId !== layout.venueId) assert.equal(decorFor(l), null, l.venueId);
  });

  it('is well-formed: finite numbers, valid colours, inside the hall', () => {
    const b = layout.bounds;
    assert.ok(decor.parts.length > 500, 'a rich scene');
    for (const p of decor.parts) {
      for (const n of [p.x, p.y, p.z, ...p.size]) assert.ok(Number.isFinite(n), `${p.shape} ${JSON.stringify(p)}`);
      assert.match(p.color, /^#[0-9a-fA-F]{6}$/);
      assert.ok(p.x > b.minX - 0.5 && p.x < b.maxX + 0.5 && p.z > b.minZ - 0.5 && p.z < b.maxZ + 0.5, `${p.shape} at ${p.x},${p.z}`);
      assert.ok(p.y >= -0.05 && p.y <= decor.wallHeight + 0.5, `${p.shape} at height ${p.y}`);
    }
  });

  it('has a chair under every seat, at the seat position and on the dais where the seat is', () => {
    for (const s of layout.seats) {
      const gy = groundHeight(decor, s.x, s.z);
      const board = decor.parts.find((p) => p.shape === 'box' && p.size[0] === 0.5 && p.size[1] === 0.05 && Math.abs(p.x - s.x) < 0.01 && Math.abs(p.z - s.z) < 0.01);
      assert.ok(board, `a chair seat board at ${s.id}`);
      assert.ok(Math.abs(board.y - (gy + 0.42)) < 0.01, `${s.id}: seat board at ${board.y}`);
    }
  });

  it('is within the budget: parts, and few groups (so few draw calls)', () => {
    assert.ok(decor.parts.length < 3000, String(decor.parts.length));
    const groups = new Set(decor.parts.map((p) => `${p.group ?? 'static'}/${p.unlit ? 'unlit' : 'lit'}`));
    assert.ok(groups.size <= 16, `draw groups: ${[...groups].join(', ')}`);
  });

  it('raises the outer walls to the hall height and replaces the blockout furniture', () => {
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
    assert.equal(spec.boxes.length, layout.colliders.length, 'the colliders still exist for walking');
  });
});
