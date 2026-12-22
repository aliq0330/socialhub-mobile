import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATEGORIES, PIECES, finishOf, isOn, pieceKeys } from '../catalog.ts';
import { FINISHES, albedoOf, finishesIn, groupsFor } from '../finishes.ts';
import { OPENINGS } from '../openings.ts';
import { normalizeDoc } from '../normalize.ts';
import { flightOf, progress } from '../stairs.ts';
import { daylight } from '../sun.ts';

test('every piece is complete', () => {
  assert.ok(Object.keys(PIECES).length > 240);
  for (const [k, p] of Object.entries(PIECES)) {
    assert.ok(CATEGORIES.includes(p.cat), k);
    for (const [slot, [s, c]] of Object.entries(p.slots)) {
      assert.ok(FINISHES[s], `${k}.${slot}: ${s}`);
      assert.match(c, /^#[0-9a-f]{6}$/);
    }
    assert.ok(p.max[0] > p.min[0] && p.max[1] > p.min[1] && p.max[2] > p.min[2], k);
    if (p.act === 'light') assert.ok(p.light, k);
    if (p.act === 'tv' || p.act === 'pc') assert.ok(p.screen, k);
    if (p.place === 'ceiling') assert.ok(p.max[1] <= 0.02, k);
  }
  for (const c of CATEGORIES) assert.ok(pieceKeys(c).length >= 4, c);
});

test('finishes', () => {
  for (const p of ['wall', 'floor', 'ceiling', 'outside', 'roof', 'item', 'edge'] as const) for (const g of groupsFor(p)) assert.ok(finishesIn(g).length > 0, g);
  assert.ok(albedoOf({ s: 'walnut', c: '#ffffff' })[0] < 0.3);
  assert.deepEqual(finishOf({ k: 'sofa-line-2', m: { fabric: { s: 'velvet', c: '#112233' } } }, 'fabric'), { s: 'velvet', c: '#112233' });
  assert.equal(finishOf({ k: 'sofa-line-2' }, 'fabric').s, 'linen');
  assert.equal(isOn({ k: 'lamp-arc' }), true);
  assert.equal(isOn({ k: 'tv-65' }), false);
});

test('opening sizes lie within their own limits', () => {
  for (const [k, o] of Object.entries(OPENINGS)) assert.ok(o.w >= o.min[0] && o.w <= o.max[0] && o.h >= o.min[1] && o.h <= o.max[1], k);
});

test('a stair climbs one level in comfortable steps', () => {
  const f = flightOf({ l: 0, x: 0, z: 0, r: 0, w: 1 }, { levels: [2.8, 2.8] });
  assert.ok(f.rise > 0.16 && f.rise < 0.2);
  assert.ok(f.foot[1] > f.head[1]); // climbs towards -z
  assert.ok(Math.abs(progress(f, 0, 0) - 0.5) < 1e-9);
  const e = flightOf({ l: 0, x: 0, z: 0, r: 3, w: 1 }, { levels: [2.8, 2.8] });
  assert.ok(e.head[0] > e.foot[0] + 3);
});

test('unreadable homes are refused, damaged ones repaired', () => {
  assert.equal(normalizeDoc(null), null);
  assert.equal(normalizeDoc({ v: 99, plot: {}, levels: [] }), null);
  const d = normalizeDoc({
    v: 1, plot: { w: 1e9, d: 20 }, levels: [NaN, 3, 3, 3, 3, 3],
    walls: [{ id: 'a', ax: 0, az: 0, bx: 4, bz: 0, t: -3, fa: { s: 'nope', c: 'red' } }, { id: 'a', ax: 1, az: 1, bx: 1, bz: 5 }, { ax: 1, az: 1, bx: 1, bz: 1 }, 7],
    openings: [{ w: 'a', k: 'door', at: 99 }, { w: 'zz', k: 'door', at: 1 }, { w: 'a', k: 'portal', at: 1 }],
    items: [{ k: 'sofa-line-2', x: 900, m: { fabric: { s: 'velvet', c: '#AABBCC' }, hack: 1 } }, { k: '__proto__' }, { k: 'unknown' }],
  })!;
  assert.equal(d.plot.w, 60);
  assert.equal(d.levels.length, 4);
  assert.equal(d.walls.length, 2);
  assert.notEqual(d.walls[0]!.id, d.walls[1]!.id);
  assert.ok(d.walls[0]!.t > 0);
  assert.equal(d.openings.length, 1);
  assert.equal(d.openings[0]!.at, 4);
  assert.equal(d.items.length, 1);
  assert.deepEqual(d.items[0]!.m, { fabric: { s: 'velvet', c: '#aabbcc' } });
  assert.deepEqual(normalizeDoc(JSON.parse(JSON.stringify(d))), d);
});

test('the light follows the hour', () => {
  const at = (hour: number, sky: 'clear' | 'overcast' = 'clear') => daylight({ hour, sky, north: 0 });
  assert.ok(at(13).height > 0.8);
  assert.ok(at(8).dir[0] > 0.3 && at(18).dir[0] < -0.3);
  assert.ok(at(13).dir[2] > 0);
  assert.equal(at(23).night, 1);
  assert.equal(at(13).night, 0);
  assert.ok(at(19).sun[2] / at(19).sun[0] < at(13).sun[2] / at(13).sun[0]);
  assert.ok(at(13, 'overcast').sun[0] < 1);
  for (let h = 0; h <= 24; h += 0.5) {
    const d = at(h);
    assert.ok(Math.abs(Math.hypot(...d.dir) - 1) < 1e-6 && d.dir[1] > -0.05, `${h}`);
    for (const v of [...d.sun, ...d.zenith, ...d.horizon, ...d.ground]) assert.ok(Number.isFinite(v) && v >= 0);
  }
});
