import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as THREE from 'three';

import { applyEye } from '../../rendering/eye.ts';
import { FLORA, plantShape, plantsOf } from '../../rendering/flora.ts';
import { decorSolid, islandSolid, lampsOf } from '../../rendering/islandModel.ts';
import { earsOf, Kit, type Solid } from '../../rendering/kit.ts';
import { landMesh } from '../../rendering/landMesh.ts';
import { along, roadsOf } from '../../rendering/roads.ts';
import { hasModel, TOWN, venueSolid } from '../../rendering/venueModels.ts';
import { FOV, MapCamera, NEAREST } from '../camera.ts';
import { goldAt, nightAt, skyOver } from '../daylight.ts';
import { heightAt, makeGround } from '../ground.ts';
import { SignBoard, type Sign } from '../labels.ts';
import { isVenueListed } from '../../../venues/public.ts';
import { standsAt } from '../../rendering/islandModel.ts';
import { areaById, islandAt, islandSpot, PLOT, plotAt, reachOf, VENUE_SPOTS, ZONES } from '../layout.ts';
import { heightMain, landOf, themeOf, wetMain } from '../terrain.ts';
import { crossing } from '../../rendering/flora.ts';

const near = (a: number, b: number, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ~ ${b}`);
/** Signed volume: positive when the triangles look outwards. */
function volume(s: Solid): number {
  let v = 0;
  const p = s.position;
  for (let i = 0; i < s.index.length; i += 3) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2].flatMap((q) => [...p.slice(s.index[i + q]! * 3, s.index[i + q]! * 3 + 3)]);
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
  for (let i = 0; i < 20 * 3; i += 3) x += p[i]! / 20;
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
  assert.equal(c.d, reachOf(1).d);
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
  assert.ok(c.x > 5 && c.x <= reachOf(1).x1);
});

test('every venue has its model, its place on land and one zone', () => {
  assert.equal(VENUE_SPOTS.length, 15);
  for (const v of VENUE_SPOTS) {
    assert.ok(hasModel(v.id), v.id);
    assert.ok(landOf(1, v.x, v.z) > 3 && wetMain(v.x, v.z) < -4, v.id);
    // the houses around it included
    const now = venueSolid(v.id, standsAt(v.id));
    assert.ok(now.count / 3 < 7000, `${v.id}: ${now.count / 3} triangles as it stands`);
    // from the far view hardly more than walls and roofs are left
    assert.ok(now.cuts[1]! / 3 < 2500, `${v.id}: ${now.cuts[1]! / 3} large triangles`);
    assert.ok(venueSolid(v.id).count / 3 < 7000, `${v.id}: ${venueSolid(v.id).count / 3} triangles`);
    assert.equal(ZONES.filter((z) => z.venues.includes(v.id)).length, 1, v.id);
  }
});

test('a shut venue is a garden, scenery or a block of the old town on the map, never its own building', () => {
  for (const v of VENUE_SPOTS) {
    if (v.id === 'park-evening') continue;
    if (isVenueListed(v.id)) assert.equal(standsAt(v.id), v.id);
    else assert.ok(['park', 'beach', TOWN].includes(standsAt(v.id)), v.id);
  }
  // everybody has a home of their own: the ready-made one is not on the map
  assert.notEqual(standsAt('home'), 'home');
});

/** Two turned squares: how far apart they are along the best of their four sides (negative = they overlap). */
function apart(p: { x: number; z: number; ry: number }, q: { x: number; z: number; ry: number }): number {
  let best = -99;
  for (const ry of [p.ry, p.ry + Math.PI / 2, q.ry, q.ry + Math.PI / 2]) {
    const [ax, az] = [Math.cos(ry), -Math.sin(ry)];
    const half = (r: number) => (PLOT / 2) * (Math.abs(Math.cos(r - ry)) + Math.abs(Math.sin(r - ry)));
    best = Math.max(best, Math.abs((q.x - p.x) * ax + (q.z - p.z) * az) - half(p.ry) - half(q.ry));
  }
  return best;
}
test('plots lie on dry land, apart from each other, from the streets and from the venues, on every island', () => {
  for (const n of [1, 2, 3, 4, 9, 30]) {
    const is = islandAt(n);
    const plots = is.areas.flatMap((a) => a.plots);
    assert.equal(plots.length, n === 1 ? 202 : 229);
    const g = all(makeGround(n));
    for (const p of plots) {
      const id = `${p.area}:${p.no}`;
      const [px, pz] = [p.x - is.x, p.z - is.z];
      const [c, s] = [Math.cos(p.ry), Math.sin(p.ry)];
      for (const [u, v] of [[-4, -4], [4, -4], [-4, 4], [4, 4], [0, 0]] as const) {
        const [x, z] = [px + c * u + s * v, pz - s * u + c * v];
        assert.ok(landOf(n, x, z) > 2, `${id} lies in the sea`);
        if (n === 1) assert.ok(wetMain(x, z) < 0, `${id} lies in the lake`);
      }
      assert.ok(heightAt(g, px, pz) <= p.y - 0.05, `${id}: the ground looks through`);
      assert.ok(!crossing(n, null, px, pz, 3.6), `${id} lies on a street`);
      for (const q of plots) if (q.no !== p.no || q.area !== p.area) if (Math.hypot(p.x - q.x, p.z - q.z) < 12) assert.ok(apart(p, q) > -0.05, `${id} ${q.area}:${q.no}`);
      if (n === 1) for (const v of VENUE_SPOTS) assert.ok(Math.abs(p.x - v.x) >= v.size || Math.abs(p.z - v.z) >= v.size, `${id} ${v.id}`);
    }
  }
  assert.ok(heightMain(-55, -150) > 20);
});

test('showers are rare, it snows only on the snowy island, and everybody has the same weather', () => {
  const day = (island: number) => Array.from({ length: 2000 }, (_, i) => skyOver(island, 1.79e12 + i * 40 * 60_000));
  const share = (island: number, sky: string) => day(island).filter((s) => s === sky).length / 2000;
  assert.ok(share(1, 'rain') > 0.08 && share(1, 'rain') < 0.18, `${share(1, 'rain')}`);
  assert.ok(share(3, 'snow') > 0.45 && share(3, 'snow') < 0.65 && share(3, 'rain') === 0);
  assert.equal(share(1, 'snow'), 0);
  assert.deepEqual(day(2), day(2));
  assert.notDeepEqual(day(1), day(2));
});

test('the places people live at never move', () => {
  const place = (area: string, no: number) => {
    const p = plotAt(area, no)!;
    return [p.x, p.z, p.ry].map((v) => Math.round(v * 10) / 10);
  };
  // the first plot, one in the middle and the last one of every neighbourhood
  const pinned = JSON.parse(readFileSync('src/features/map/engine/__tests__/places.json', 'utf8')) as Record<string, number[][]>;
  for (const n of [1, 2, 3, 4]) for (const a of islandAt(n).areas) assert.deepEqual([1, Math.ceil(a.plots.length / 2), a.plots.length].map((no) => place(a.id, no)), pinned[a.id], a.id);
});

test('islands never touch, and their plots are found again by name', () => {
  for (let a = 1; a < 40; a++) for (let b = a + 1; b < 40; b++) {
    const [p, q] = [islandSpot(a), islandSpot(b)];
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > (a === 1 ? 300 : 285), `${a} ${b}`);
  }
  assert.equal(plotAt('i3-c', 33)?.area, 'i3-c');
  assert.equal(plotAt('i3-c', 34), null);
  for (const bad of ['', 'i0-a', 'i1-i', 'i2-h', 'x', 'i1-a ']) assert.equal(areaById(bad), null);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(themeOf), ['green', 'tropic', 'snow', 'autumn', 'blossom', 'sun', 'tropic']);
});

test('an island is the same for everybody and within the budget of a phone', () => {
  for (const n of [1, 2]) {
    const g = all(makeGround(n));
    const land = all(landMesh(g));
    const solid = all(islandSolid(g));
    const most = n === 1 ? [100_000, 45_000, 20_000] : [25_000, 20_000, 16_000];
    assert.ok(solid.count / 3 < most[0]! && land.index.length / 3 < most[1]! && all(decorSolid(g)).count / 3 < most[2]!, `island ${n}: ${solid.count / 3}, ${land.index.length / 3}`);
    assert.ok(land.coarse.length < land.index.length / 6);
    const plants = all(plantsOf(g));
    assert.ok(plants.length > 500 && plants.length < 2600, `${plants.length} plants`);
    assert.deepEqual(all(plantsOf(g)), plants);
    for (const p of plants) assert.ok(landOf(n, p.x, p.z) > 2 && !crossing(n, null, p.x, p.z, 0), `a ${p.kind} at ${p.x}, ${p.z}`);
    assert.ok(lampsOf(g).length / 3 > 60);
  }
  for (const k of FLORA) assert.ok(plantShape(k, 0).count > plantShape(k, 1).count && plantShape(k, 1).count > plantShape(k, 2).count);
});

test('streets lie above the ground, and whoever drives along one stays on it', () => {
  for (const n of [1, 3]) {
    const g = all(makeGround(n));
    for (const r of roadsOf(g)) for (let way = 0; way < r.long; way += 3) {
      const q = along(r, way);
      assert.ok(q.y >= heightAt(g, q.x, q.z) - 0.08, `${n}: ${q.x}, ${q.z}`);
      near(Math.hypot(q.dx, q.dz), 1);
    }
  }
});

test('the map turns under two fingers around the point between them, and a flight takes the shorter way back', () => {
  const c = new MapCamera(reachOf(1), { x: 0, z: 0, d: 200 });
  c.size(390, 700);
  const a = c.ground(120, 420)!;
  c.turn(0.7, 120, 420);
  const b = c.ground(120, 420)!;
  near(a.x, b.x, 0.2);
  near(a.z, b.z, 0.2);
  for (let i = 0; i < 9; i++) c.turn(0.6, 195, 350);
  assert.ok(Math.abs(c.yaw) <= Math.PI);
  c.still = true;
  c.fly(c.whole());
  near(c.yaw, c.whole().yaw!);
});

test('on a hill the finger finds what is seen, not what lies behind it', () => {
  const c = new MapCamera(reachOf(1), { x: 20, z: 10, d: 70 });
  c.size(390, 700);
  c.floor = (x) => (x > 0 ? 12 : 0);
  c.place();
  const p = c.pick(195, 350)!;
  const s = c.project(p.x, 12, p.z);
  near(s.x, 195, 1);
  near(s.y, 350, 1);
});

test('signs: important ones first, none over another, chosen by distance and filter', () => {
  const c = new MapCamera(reachOf(1), { x: 0, z: 0, d: 600 });
  c.size(390, 700);
  const sign = (id: string, kind: Sign['kind'], x: number, z: number): Sign => ({ id, kind, x, y: 0, z, title: 'Sinema', wide: 110 });
  const signs = [sign('z', 'zone', 0, 0), sign('v1', 'venue', 0, 0), sign('v2', 'venue', 0, 3), sign('p', 'plot', 0, 17)];
  const b = new SignBoard();
  const o = { filter: null, selected: null, dt: 1, still: false, top: 0 } as const;
  const ids = (x: { filter?: 'venues' | 'land' | null; selected?: string | null } = {}) => b.arrange(signs, c, { ...o, ...x }).map((p) => p.sign.id);
  signs.push(sign('i', 'island', 0, 0));
  assert.deepEqual(ids(), ['i']);
  c.fly({ x: 0, z: 0, d: 400 }, 1);
  c.step(1);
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
