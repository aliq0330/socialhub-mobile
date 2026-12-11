import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { WEDDING_DAIS } from '../../../engine/layouts/weddingHall.ts';
import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { sitDown, standUp, createPlayerState } from '../../../engine/movement.ts';
import { findSeatPath } from '../../../engine/pathfinding.ts';
import { setActiveLanguage } from '../../../../../core/i18n/translate.ts';
import { decorFor, groundHeight, signText, SOFT_SHAPES } from '../decor/index.ts';
import { buildDecor } from '../buildDecor.ts';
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
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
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

  it('exists for the fifteen dressed venues only; the others are still the plain blockout', () => {
    assert.ok(decor);
    const dressed = new Set(['wedding-registry-office', 'courtroom', 'cinema-hall', 'cafe', 'restaurant', 'concert-arena', 'nightclub', 'game-arcade', 'hotel-lobby', 'home', 'shopping-mall', 'park', 'beach', 'stadium', 'festival']);
    for (const l of BUILT_IN_LAYOUTS) assert.equal(decorFor(l) !== null, dressed.has(l.venueId), l.venueId);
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
    const kind = (p: (typeof decor.parts)[number]) => (p.shape === 'blob' || p.shape === 'pad' ? 'shade' : p.shape === 'glow' || p.shape === 'shaft' ? 'glow' : p.unlit ? 'unlit' : 'lit');
    const groups = new Set(decor.parts.map((p) => `${p.group ?? 'static'}/${kind(p)}`));
    assert.ok(groups.size <= 20, `draw groups: ${[...groups].join(', ')}`);
  });

  it('raises the outer walls to the hall height and replaces the blockout furniture', () => {
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
    assert.equal(spec.boxes.length, layout.colliders.length, 'the colliders still exist for walking');
  });
});

describe('wedding registry office: dais from the sides', () => {
  const decor = decorFor(layout)!;
  const side = WEDDING_DAIS.sideRamp!;

  it('has side ramps: 0 outside them, half way up half the height, the full height on the dais', () => {
    assert.ok(side > 0);
    const { minX, maxX, minZ, maxZ } = WEDDING_DAIS.rect;
    const z = (minZ + maxZ) / 2;
    assert.equal(groundHeight(decor, maxX + side + 0.01, z), 0);
    assert.ok(Math.abs(groundHeight(decor, maxX + side / 2, z) - WEDDING_DAIS.height / 2) < 1e-9);
    assert.ok(Math.abs(groundHeight(decor, minX - side / 2, z) - WEDDING_DAIS.height / 2) < 1e-9);
    assert.equal(groundHeight(decor, maxX, z), WEDDING_DAIS.height);
    assert.equal(groundHeight(decor, maxX + side / 2, maxZ + 0.1), 0, 'behind the dais is the wall side');
  });

  it('no wall stands along the dais any more: a witness seat is reached from the side without the detour to the front', () => {
    for (const c of layout.colliders) assert.ok(!(c.minX > 4.3 && c.maxX < 4.9 && c.minZ < 8 && c.maxZ > 8), 'no collider on the dais side');
    for (const [from, id] of [[{ x: 6, z: 9 }, 'witness-2'], [{ x: -6, z: 9 }, 'witness-1']] as const) {
      const seat = layout.seats.find((s) => s.id === id)!;
      const path = findSeatPath(layout, from, seat);
      assert.ok(path, id);
      let len = 0;
      let at: { x: number; z: number } = from;
      for (const wp of path) {
        len += Math.hypot(wp.x - at.x, wp.z - at.z);
        at = wp;
      }
      assert.ok(len < 5, `${id}: ${len.toFixed(1)} m`);
    }
  });
});

describe('wedding registry office: painted light, shadow and signs', () => {
  const decor = decorFor(layout)!;
  const soft = decor.parts.filter((p) => SOFT_SHAPES.includes(p.shape));

  it('has a beam and a light patch for each of the six windows, the beams hanging on their wall', () => {
    const shafts = decor.parts.filter((p) => p.shape === 'shaft');
    assert.equal(shafts.length, 6);
    assert.deepEqual(shafts.map((p) => p.group).sort(), ['east', 'east', 'east', 'west', 'west', 'west']);
    assert.equal(decor.parts.filter((p) => p.shape === 'glow').length, 6);
  });

  it('has a soft shadow under every seat, flower stand, plant and table', () => {
    for (const s of layout.seats) assert.ok(decor.parts.some((p) => p.shape === 'blob' && Math.abs(p.x - s.x) < 0.1 && Math.abs(p.z - s.z) < 0.1), `a shadow under ${s.id}`);
    assert.ok(decor.parts.filter((p) => p.shape === 'blob').length >= 35 + 8 + 4);
    assert.ok(decor.parts.filter((p) => p.shape === 'pad').length >= 8);
  });

  it('every soft part has a strength between 0 and 1', () => {
    assert.ok(soft.length > 60);
    for (const p of soft) {
      const strength = p.shape === 'shaft' ? p.size[3]! : p.shape === 'blob' ? p.size[1]! : p.size[2]!;
      assert.ok(strength > 0 && strength <= 1, `${p.shape} strength ${strength}`);
    }
  });

  it('the signs are translated words, in both languages, near what they name', () => {
    assert.equal(decor.signs.length, 4);
    for (const sign of decor.signs) {
      const words = (['tr', 'en'] as const).map((lang) => {
        setActiveLanguage(lang);
        return signText(sign.id);
      });
      setActiveLanguage('tr');
      assert.ok(words.every((w) => w.length > 1 && !w.includes('venueSigns')), `${sign.id}: ${words.join(' / ')}`);
      assert.notEqual(words[0], words[1], `${sign.id} differs between the languages`);
      assert.ok(sign.within > 5);
    }
    assert.equal(new Set(decor.signs.map((s) => s.id)).size, decor.signs.length);
  });

  it('builds into a few meshes: lit, unlit, painted shadow and painted light, soft ones with an alpha per vertex', () => {
    const owned: import('three').BufferGeometry[] = [];
    const built = buildDecor(decor, owned);
    let meshes = 0;
    let soft4 = 0;
    for (const group of Object.values(built.groups)) {
      for (const child of group!.children) {
        meshes += 1;
        const mesh = child as import('three').Mesh;
        if (mesh.renderOrder > 0) {
          assert.equal(mesh.geometry.getAttribute('color').itemSize, 4);
          soft4 += 1;
        } else assert.equal(mesh.geometry.getAttribute('color').itemSize, 3);
      }
    }
    assert.ok(meshes <= 22, `${meshes} meshes`);
    assert.ok(soft4 >= 2);
    for (const g of owned) g.dispose();
  });
});
