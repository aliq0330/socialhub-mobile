import assert from 'node:assert/strict';
import test from 'node:test';

import * as THREE from 'three';

import { applyEye } from '../../rendering/eye.ts';
import { hasModel } from '../../rendering/venueModels.ts';
import { islandSolid } from '../../rendering/islandModel.ts';
import { earsOf, Kit, type Solid } from '../../rendering/kit.ts';
import { FOV, MapCamera, NEAREST } from '../camera.ts';
import { goldAt, nightAt } from '../daylight.ts';
import { SignBoard, type Sign } from '../labels.ts';
import { areaById, islandAt, islandSpot, PLOT, plotAt, reachOf, VENUE_SPOTS, ZONES } from '../layout.ts';
import { coastHomes, coastMain, heightHomes, heightMain, hillMain } from '../terrain.ts';

const near = (a: number, b: number, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ~ ${b}`);
/** Signed volume: positive when the triangles look outwards. */
function volume(s: Solid): number {
  let v = 0;
  const p = s.position;
  for (let i = 0; i < p.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.slice(i, i + 9) as unknown as number[];
    v += (ax! * (by! * cz! - bz! * cy!) + ay! * (bz! * cx! - bx! * cz!) + az! * (bx! * cy! - by! * cx!)) / 6;
  }
  return v;
}
const all = <T>(g: Generator<void, T>): T => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};

test('pieces look outwards and have the size they are asked for', () => {
  const turned = { rx: 0.4, ry: 1, rz: 0.3 };
  near(volume(new Kit().box(2, 3, 4, '#ffffff', 0, 0, 0, turned).solid()), 24, 1e-2);
  assert.ok(volume(new Kit().ball(1, '#ffffff', 0, 2, 0, 1).solid()) > 3);
  assert.ok(volume(new Kit().cyl(1, 1, 2, '#ffffff', 0, 0, 0, 24).solid()) > 5.5);
  near(volume(new Kit().roof(4, 2, 3, '#ffffff').solid()), 12, 1e-2);
  assert.ok(volume(new Kit().hip(4, 2, 3, '#ffffff').solid()) > 6);
  assert.ok(volume(new Kit().dome(1, '#ffffff').solid()) > 1.7);
  assert.ok(volume(new Kit().ring(4, 3, 3, 2, 1, '#ffffff').solid()) > 0);
  assert.ok(volume(new Kit().wheel(4, 0.2, '#ffffff').solid()) > 0);
});

test('an outline of any shape gets a top, whichever way it runs', () => {
  const l = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]] as const;
  near(volume(new Kit().prism(l, 1, '#ffffff').solid()), 12, 1e-2);
  near(volume(new Kit().prism([...l].reverse(), 1, '#ffffff').solid()), 12, 1e-2);
  assert.equal(earsOf([[0, 0], [0, 1], [1, 1], [1, 0]]).length, 2);
});

test('places, turns and scales are nested', () => {
  const k = new Kit();
  k.at(10, 0, 0, Math.PI / 2, 2).box(1, 1, 1, '#ffffff', 0, 0, 3).up().box(1, 1, 1, '#ffffff');
  const p = k.solid().position;
  let x = 0;
  for (let i = 0; i < 30 * 3; i += 3) x += p[i]! / 30;
  near(x, 16, 0.1);
});

test('what is under a finger is drawn there again', () => {
  const c = new MapCamera(reachOf(1), { x: 12, z: -7, d: 90 });
  c.size(390, 700);
  for (const lift of [0, 0.2]) {
    c.lift = lift;
    const g = c.ground(100, 420)!;
    const p = c.project(g.x, 0, g.z);
    near(p.x, 100, 0.01);
    near(p.y, 420, 0.01);
  }
});

test('the drawn picture and the signs agree', () => {
  const c = new MapCamera(reachOf(1), { x: 12, z: -7, d: 90 });
  c.size(390, 844);
  const eye = new THREE.PerspectiveCamera(FOV);
  for (const lift of [0, 0.2]) {
    c.lift = lift;
    applyEye(eye, c, 390, 844);
    for (const [x, y, z] of [[0, 0, 0], [30, 8, -20], [5, 2, 12]] as const) {
      const v = new THREE.Vector3(x, y, z).project(eye);
      const p = c.project(x, y, z);
      near(((v.x + 1) / 2) * 390, p.x, 0.05);
      near(((1 - v.y) / 2) * 844, p.y, 0.05);
    }
  }
});

test('dragging keeps the ground under the finger, zooming keeps the point between the fingers', () => {
  const c = new MapCamera(reachOf(1), { x: 0, z: 0, d: 200 });
  c.size(390, 700);
  const a = c.ground(150, 300)!;
  c.drag(150, 300, 190, 360);
  const b = c.ground(190, 360)!;
  near(a.x, b.x, 0.5);
  near(a.z, b.z, 0.5);
  c.zoom(0.8, 190, 360);
  const d = c.ground(190, 360)!;
  near(b.x, d.x, 1);
  near(b.z, d.z, 1);
  c.zoom(0.0001, 195, 350);
  assert.equal(c.d, NEAREST);
  c.zoom(1e6, 195, 350);
  assert.equal(c.d, 720);
});

test('a flight arrives, says so once, and stands still afterwards; without motion it is there at once', () => {
  const c = new MapCamera(reachOf(1), { x: 0, z: 0, d: 600 });
  let done = 0;
  c.fly({ x: 30, z: 20, d: 60 }, 500, () => done++);
  for (let i = 0; i < 40; i++) c.step(1 / 30);
  assert.deepEqual([c.x, c.z, Math.round(c.d), done], [30, 20, 60, 1]);
  assert.equal(c.step(1 / 30), false);
  c.still = true;
  c.fly({ x: 0, z: 0, d: 300 }, 500, () => done++);
  assert.deepEqual([c.x, c.d, done], [0, 300, 2]);
});

test('letting go glides on and comes to rest inside the map', () => {
  const c = new MapCamera(reachOf(1), { x: 0, z: 0, d: 200 });
  c.size(390, 700);
  c.release(-900, 0);
  let n = 0;
  while (c.step(1 / 30) && n < 400) n++;
  assert.ok(n > 5 && n < 200, `${n}`);
  assert.ok(c.x > 5 && c.x <= 104);
});

test('every venue has its model, its place on land and one zone', () => {
  assert.equal(VENUE_SPOTS.length, 15);
  for (const v of VENUE_SPOTS) {
    assert.ok(hasModel(v.id), v.id);
    assert.ok(coastMain(v.x, v.z) < 0.955, v.id);
    assert.equal(ZONES.filter((z) => z.venues.includes(v.id)).length, 1, v.id);
  }
});

test('plots lie flat on dry land, apart from each other and from the venues, on every island', () => {
  for (const n of [1, 2, 3, 9, 10, 30]) {
    const is = islandAt(n);
    const plots = is.areas.flatMap((a) => a.plots);
    assert.equal(plots.length, n === 1 ? 46 : 54);
    for (const p of plots) {
      for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]] as const) {
        const [x, z] = [p.x + dx - is.x, p.z + dz - is.z];
        near(n === 1 ? heightMain(x, z) : heightHomes(x, z, n), 0, 0.02);
      }
      for (const q of plots) if (q !== p) assert.ok(Math.abs(p.x - q.x) >= PLOT || Math.abs(p.z - q.z) >= PLOT, `${p.area}${p.no} ${q.area}${q.no}`);
      if (n === 1) for (const v of VENUE_SPOTS) assert.ok(Math.abs(p.x - v.x) >= v.size || Math.abs(p.z - v.z) >= v.size, `${p.area}${p.no} ${v.id}`);
    }
  }
  assert.ok(hillMain(-58, -50) > 10 && coastHomes(0, 0, 2) === 0);
});

test('islands never touch, and their plots are found again by name', () => {
  for (let a = 1; a < 40; a++) for (let b = a + 1; b < 40; b++) {
    const p = islandSpot(a);
    const q = islandSpot(b);
    assert.ok(Math.abs(p.x - q.x) > (a === 1 ? 190 : 150) || Math.abs(p.z - q.z) > (a === 1 ? 150 : 126), `${a} ${b}`);
  }
  assert.equal(plotAt('i3-c', 14)?.area, 'i3-c');
  assert.equal(plotAt('i3-c', 15), null);
  for (const bad of ['', 'i0-a', 'i1-d', 'x', 'i1-a ']) assert.equal(areaById(bad), null);
});

test('an island is made once, within the budget of a phone', () => {
  const main = all(islandSolid(1, false));
  assert.ok(main.count / 3 > 40_000 && main.count / 3 < 150_000, `${main.count / 3} triangles`);
  assert.equal(all(islandSolid(1, false)), main);
  assert.ok(all(islandSolid(2, false)).count / 3 < 40_000);
});

test('signs: important ones first, none over another, chosen by distance and filter', () => {
  const c = new MapCamera(reachOf(1), { x: 0, z: 0, d: 600 });
  c.size(390, 700);
  const sign = (id: string, kind: Sign['kind'], x: number, z: number): Sign => ({ id, kind, x, y: 0, z, title: 'Sinema', wide: 110 });
  const signs = [sign('z', 'zone', 0, 0), sign('v1', 'venue', 0, 0), sign('v2', 'venue', 0, 3), sign('p', 'plot', 0, 17)];
  const b = new SignBoard();
  const o = { filter: null, selected: null, dt: 1, still: false, top: 0 } as const;
  const ids = (x: { filter?: 'venues' | 'land' | null; selected?: string | null } = {}) => b.arrange(signs, c, { ...o, ...x }).map((p) => p.sign.id);
  assert.deepEqual(ids(), ['z']);
  c.fly({ x: 0, z: 0, d: 100 }, 1);
  c.step(1);
  assert.deepEqual(ids().sort(), ['p', 'v2']);
  assert.deepEqual(ids({ selected: 'v1' }).sort(), ['p', 'v1']);
  assert.deepEqual(ids({ filter: 'land' }), ['p']);
  const at = b.placed[0]!;
  assert.equal(b.at(at.x, at.y - 10)?.id, 'p');
  assert.equal(b.at(at.x + 200, at.y)?.id, undefined);
});

test('night, day and the golden hours', () => {
  assert.deepEqual([nightAt(0), nightAt(12), nightAt(23), nightAt(17)], [1, 0, 1, 0]);
  assert.ok(nightAt(19.7) > 0.3 && nightAt(19.7) < 0.7);
  assert.ok(goldAt(18.6) === 1 && goldAt(12) === 0);
});
