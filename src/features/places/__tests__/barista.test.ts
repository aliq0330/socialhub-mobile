import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../../world/engine/layouts/index.ts';
import { findPath, isOpen } from '../../world/engine/pathfinding.ts';
import type { WorldLayout } from '../../world/engine/types.ts';
import { createBarista, SERVE_AT, standFor, WALK_SPEED, type Barista, type BaristaPose, type Guest, type Order } from '../engine/barista.ts';
import { CAFE_SONGS, cafeSongAt } from '../engine/cafeMusic.ts';

const all = BUILT_IN_LAYOUTS as unknown as Iterable<WorldLayout>;
const cafe = [...all].find((l) => l.venueId === 'cafe')!;
const floor = { path: (a: { x: number; z: number }, b: { x: number; z: number }) => findPath(cafe, a, b), open: (x: number, z: number) => isOpen(cafe, x, z) };
const at = (seatId: string, id = 'ali'): Guest => {
  const s = cafe.seats.find((q) => q.id === seatId)!;
  return { id, x: s.x, z: s.z, seatId, sits: true };
};
/** Lives on at 30 pictures a second and hands every pose to `see`. */
function live(b: Barista, guests: () => readonly Guest[], from: number, seconds: number, see: (p: BaristaPose, t: number) => void): number {
  let t = from;
  for (; t < from + seconds; t += 1 / 30) see(b.step(t, guests()), t);
  return t;
}
const inBar = (p: { x: number; z: number }) => p.z > 5.2 && p.z < 6.1 && Math.abs(p.x) < 3.4;

describe('barista', () => {
  it('knows where to serve every chair of the café, within reach of who sits there', () => {
    for (const s of cafe.seats) {
      const p = SERVE_AT[s.id];
      assert.ok(p, s.id);
      assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 1.25, `${s.id} ${Math.hypot(p.x - s.x, p.z - s.z)}`);
      // in front of the guest, not behind the chair
      assert.ok((p.x - s.x) * Math.sin(s.rot) + (p.z - s.z) * Math.cos(s.rot) > 0.25, `${s.id} is not in front`);
    }
  });
  it('finds a place to stand at every table, also when every other chair of it is taken', () => {
    for (const s of cafe.seats) {
      if (s.id.startsWith('stool')) continue;
      const others = cafe.seats.filter((q) => Math.hypot(q.x - s.x, q.z - s.z) < 2);
      const p = standFor(floor, SERVE_AT[s.id]!, { x: 3.6, z: 4.4 }, others);
      assert.ok(p, s.id);
      assert.ok(floor.path({ x: 3.6, z: 4.4 }, p), `${s.id}: no way`);
      assert.ok(Math.hypot(p.x - SERVE_AT[s.id]!.x, p.z - SERVE_AT[s.id]!.z) < 1.5, s.id);
    }
  });
  for (const s of cafe.seats) {
    it(`brings an order to ${s.id} and goes back to work`, () => {
      const served: Order[] = [];
      const b = createBarista(floor, { served: (o) => served.push(o) });
      const g = at(s.id);
      let t = live(b, () => [g], 0, 3, () => undefined);
      b.order({ n: 1, item: 'tea', to: 'ali' });
      let last: BaristaPose | null = null;
      let servedAt = 0;
      let carried = false;
      t = live(b, () => [g], t, 48, (p, now) => {
        // never through furniture, never faster than a walk
        assert.ok(inBar(p) || floor.open(p.x, p.z) || cafe.colliders.every((c) => p.x < c.minX || p.x > c.maxX || p.z < c.minZ || p.z > c.maxZ), `${s.id}: stands in something at ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
        if (last) assert.ok(Math.hypot(p.x - last.x, p.z - last.z) <= WALK_SPEED / 30 + 0.02, 'jumps');
        if (p.clip === 'Staff_carry_walk') carried ||= p.things.some((q) => q.what === 'tray') && p.things.some((q) => q.what === 'tea');
        if (served.length && !servedAt) servedAt = now;
        last = p;
      });
      assert.equal(served.length, 1);
      assert.ok(servedAt > 5 && servedAt < 38, `served after ${servedAt}`);
      assert.ok(carried || s.id.startsWith('stool'), 'carried on the tray');
      const there = last!.things.find((q) => q.id === 'order-1');
      assert.deepEqual(there?.at, SERVE_AT[s.id]);
      assert.ok(inBar(last!), 'back behind the bar');
      assert.equal(b.busy, false);
      void t;
    });
  }
  it('takes several orders one after the other, each once', () => {
    const served: number[] = [];
    const b = createBarista(floor, { served: (o) => served.push(o.n) });
    const guests = [at('okey-a-1', 'a'), at('sofa-1', 'b'), at('c-2', 'c')];
    b.step(0, guests);
    guests.forEach((g, i) => b.order({ n: i + 1, item: 'coffee', to: g.id }));
    b.order({ n: 2, item: 'coffee', to: 'b' });
    live(b, () => guests, 0, 130, () => undefined);
    assert.deepEqual(served, [1, 2, 3]);
  });
  it('puts it on the bar for who stands, and forgets who left', () => {
    const served: number[] = [];
    const b = createBarista(floor, { served: (o) => served.push(o.n) });
    let guests: Guest[] = [{ id: 'a', x: 1, z: 3.2, seatId: null, sits: false }];
    b.step(0, guests);
    b.order({ n: 1, item: 'cake', to: 'a' });
    let line = '';
    const t = live(b, () => guests, 0, 14, (p) => { if (p.line?.say === 'bar') line = 'bar'; });
    assert.deepEqual([served, line], [[1], 'bar']);
    b.order({ n: 2, item: 'tea', to: 'a' });
    guests = [];
    const end = live(b, () => guests, t, 20, () => undefined);
    assert.deepEqual(served, [1]);
    assert.equal(b.busy, false);
    assert.equal(b.step(end + 300, guests).things.some((q) => q.id.startsWith('order')), false);
  });
  it('greets everybody once, waves, and offers a game once', () => {
    const b = createBarista(floor);
    const g = at('okey-b-1');
    b.step(0, [g]);
    b.greet('ali');
    b.greet('ali');
    const said: string[] = [];
    let waved = 0;
    let before = '';
    live(b, () => [g], 0, 40, (p, t) => {
      if (p.line && p.line.say !== before) said.push(p.line.say);
      before = p.line?.say ?? '';
      if (p.clip === 'Staff_greet') waved += 1;
      if (t > 20) b.offer();
    });
    assert.deepEqual(said, ['hello', 'offer']);
    assert.ok(waved > 60 && waved < 130, String(waved));
  });
  it('says hello once more when nobody could see the first one', () => {
    const b = createBarista(floor);
    const g = at('okey-b-1');
    b.step(0, [g]);
    b.greet('ali');
    const hellos = (from: number) => {
      let n = 0;
      let before = '';
      live(b, () => [g], from, 15, (p) => {
        if (p.line?.say === 'hello' && before !== 'hello') n += 1;
        before = p.line?.say ?? '';
      });
      return n;
    };
    assert.equal(hellos(0), 1);
    b.greet('ali', true);
    b.greet('ali', true);
    assert.equal(hellos(15), 1);
  });
  it('works at both places when nothing happens, and lives through a pause of the app', () => {
    const b = createBarista(floor);
    const clips = new Set<string>();
    live(b, () => [], 0, 60, (p) => clips.add(p.clip));
    assert.ok(clips.has('Staff_wipe') && clips.has('Staff_brew') && clips.has('Walk'));
    const g = at('nook-1');
    let served = 0;
    const c = createBarista(floor, { served: () => (served += 1) });
    c.step(0, [g]);
    c.order({ n: 1, item: 'tea', to: 'ali' });
    c.step(600, [g]);
    assert.equal(served, 1);
  });
  it('has its movements in the file', () => {
    const file = readFileSync(new URL('../../../../assets/avatars/staff.glb', import.meta.url));
    const doc = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { animations: { name: string }[] };
    const names = new Set(doc.animations.map((a) => a.name));
    for (const n of ['Staff_greet', 'Staff_thanks', 'Staff_talk', 'Staff_wipe', 'Staff_brew', 'Staff_carry', 'Staff_carry_walk', 'Staff_serve']) assert.ok(names.has(n), n);
    // with the movements of the club (bartender, DJ, doorman: clubStaff.test.ts) and the little finger of each hand, which fingers.py adds
    assert.ok(file.length < 500_000);
  });
});

describe('music of the café', () => {
  it('is the same song at the same second for everybody, one after the other', () => {
    const now = 1_798_000_000_000;
    const a = cafeSongAt(now);
    const b = cafeSongAt(now + 5000);
    if (a.id === b.id) assert.ok(Math.abs(a.startedAt - b.startedAt) < 1);
    assert.notEqual(cafeSongAt(a.endsAt + 10).id, a.id);
  });
  it('has its files, small enough to stream', () => {
    for (const s of CAFE_SONGS) assert.ok(readFileSync(new URL(`../../../../public/media/cafe/${s.id}.m4a`, import.meta.url)).length < 3_500_000, s.id);
  });
});
