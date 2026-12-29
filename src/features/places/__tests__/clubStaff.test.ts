import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../../world/engine/layouts/index.ts';
import * as hall from '../../world/engine/layouts/nightclub.ts';
import { findPath, isOpen } from '../../world/engine/pathfinding.ts';
import type { WorldLayout } from '../../world/engine/types.ts';
import { createBarista, standFor, type Barista, type BaristaPose, type Guest, type Order } from '../engine/barista.ts';
import { farFromFloor } from '../engine/clubSound.ts';
import * as staff from '../engine/clubStaff.ts';
import { TRACKS } from '../engine/tracks.ts';

const all = BUILT_IN_LAYOUTS as unknown as Iterable<WorldLayout>;
const club = [...all].find((l) => l.venueId === 'nightclub')!;
const floor = { path: (a: { x: number; z: number }, b: { x: number; z: number }) => findPath(club, a, b), open: (x: number, z: number) => isOpen(club, x, z) };
const { CLUB_COUNTER: bar, CLUB_SERVE_AT: serve } = staff;
const at = (seatId: string, id = 'ali'): Guest => {
  const s = club.seats.find((q) => q.id === seatId)!;
  return { id, x: s.x, z: s.z, seatId, sits: true };
};
function live(b: Barista, guests: readonly Guest[], from: number, seconds: number, see: (p: BaristaPose, t: number) => void): number {
  let t = from;
  for (; t < from + seconds; t += 1 / 30) see(b.step(t, guests), t);
  return t;
}
const scene = readFileSync(new URL('../../../../tools/venues/scenes/nightclub.py', import.meta.url), 'utf8');

describe('the club: one plan', () => {
  it('has the same numbers in the engine, in the hall and in the scene', () => {
    assert.deepEqual([staff.CLUB_DECKS, staff.CLUB_ASIDE, staff.CLUB_DOOR_DESK, staff.CLUB_TABLES, staff.CLUB_BOOTHS], [hall.CLUB_DECKS, hall.CLUB_ASIDE, hall.CLUB_DOOR_DESK, hall.CLUB_TABLES, hall.CLUB_BOOTHS]);
    const { front, steps } = hall.CLUB_STAGE;
    const tables = hall.CLUB_TABLES.map(([x, z]) => `(${x}, ${z})`).join(', ');
    const line = `CLUB = dict(front=${front}, steps=dict(x=${steps.x}, w=${steps.w}, d=${steps.d}), smoke=(1.4, 3.2), wings=${hall.CLUB_WINGS.x}, desk=(${hall.CLUB_DOOR_DESK.x}, ${hall.CLUB_DOOR_DESK.z}), tables=(${tables}))`;
    assert.ok(scene.includes(line), line);
  });
  it('lets everybody walk up to the decks, over both flights of steps, and back', () => {
    for (const from of [{ x: 0, z: -9.2 }, { x: -11, z: 0 }, { x: 8, z: 2 }]) {
      const way = findPath(club, from, hall.CLUB_DECKS);
      assert.ok(way, JSON.stringify(from));
      assert.ok(findPath(club, hall.CLUB_DECKS, from));
    }
    assert.ok(findPath(club, hall.CLUB_DECKS, hall.CLUB_ASIDE));
    for (const s of [-1, 1]) assert.ok(floor.open(s * hall.CLUB_STAGE.steps.x, hall.CLUB_STAGE.front - 0.9), `steps ${s}`);
  });
  it('has room before the wings of light', () => assert.ok(floor.open(hall.CLUB_WINGS.x, hall.CLUB_WINGS.z)));
});

describe('bartender', () => {
  it('knows where to serve every seat of the club, within reach of who sits there', () => {
    for (const s of club.seats) {
      const p = serve[s.id];
      assert.ok(p, s.id);
      assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 1.25, `${s.id} ${Math.hypot(p.x - s.x, p.z - s.z)}`);
      assert.ok((p.x - s.x) * Math.sin(s.rot) + (p.z - s.z) * Math.cos(s.rot) > 0.25, `${s.id} is not in front`);
    }
  });
  it('finds a place to stand at every table, also when all other seats of it are taken', () => {
    for (const s of club.seats) {
      if (s.id.startsWith('bar')) continue;
      const others = club.seats.filter((q) => Math.hypot(q.x - s.x, q.z - s.z) < 3.4);
      const p = standFor(floor, serve[s.id]!, bar.door(serve[s.id]!), others);
      assert.ok(p, s.id);
      assert.ok(floor.path(bar.door(serve[s.id]!), p), `${s.id}: no way`);
      assert.ok(Math.hypot(p.x - serve[s.id]!.x, p.z - serve[s.id]!.z) < 1.5, s.id);
    }
  });
  it('leaves the bar only through its two ends', () => {
    for (const to of [{ x: 0, z: -9 }, { x: -11, z: 4.7 }, { x: 8.9, z: -11 }]) {
      const out = bar.exit(bar.start, to);
      const end = out[out.length - 1]!;
      assert.ok(floor.open(end.x, end.z));
      assert.ok(!bar.behind(end));
    }
  });
  for (const s of club.seats) {
    it(`brings a drink to ${s.id} and goes back behind the bar`, () => {
      const served: Order[] = [];
      const b = createBarista(floor, { served: (o) => served.push(o) }, bar);
      const g = at(s.id);
      let t = live(b, [g], 0, 3, () => undefined);
      b.order({ n: 1, item: 'cocktail', to: 'ali' });
      let last: BaristaPose | null = null;
      let servedAt = 0;
      let carried = false;
      const from = t;
      t = live(b, [g], t, 75, (p, now) => {
        assert.ok(bar.behind(p) || floor.open(p.x, p.z) || club.colliders.every((c) => p.x < c.minX || p.x > c.maxX || p.z < c.minZ || p.z > c.maxZ), `${s.id}: stands in something at ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
        if (last) assert.ok(Math.hypot(p.x - last.x, p.z - last.z) <= bar.walk / 30 + 0.03, 'jumps');
        if (p.clip === 'Staff_carry_walk') carried ||= p.things.some((q) => q.what === 'cocktail');
        if (served.length && !servedAt) servedAt = now - from;
        last = p;
      });
      assert.equal(served.length, 1);
      assert.ok(servedAt > 5 && servedAt < 36, `served after ${servedAt}`);
      assert.ok(carried);
      assert.deepEqual(last!.things.find((q) => q.id === 'order-1')?.at, serve[s.id]);
      assert.ok(bar.behind(last!), 'back behind the bar');
      assert.equal(b.busy, false);
    });
  }
  it('mixes a cocktail in the shaker and pours it, a lemonade is only poured', () => {
    const clips = (item: 'cocktail' | 'lemonade') => bar.make(item).map((w) => w.clip);
    assert.deepEqual([clips('cocktail'), clips('lemonade')], [['Staff_shake', 'Staff_pour'], ['Staff_pour']]);
    const heard: string[] = [];
    const b = createBarista(floor, { sound: (x) => heard.push(x) }, bar);
    b.step(0, [at('bar-2')]);
    b.order({ n: 1, item: 'cocktail', to: 'ali' });
    live(b, [at('bar-2')], 0, 16, () => undefined);
    assert.deepEqual(heard.slice(-3), ['shake', 'pour', 'cup']);
  });
  it('puts it on the high table one stands at, on the bar for who dances', () => {
    const [x, z] = staff.CLUB_TABLES[1]!;
    const g = { id: 'a', x: x - 0.8, z, seatId: null, sits: false };
    const p = bar.top(g);
    assert.ok(Math.hypot(p.x - x, p.z - z) < 0.3 && p.y < 1.1);
    assert.ok(!bar.onTop(p));
    const q = bar.top({ ...g, x: 0, z: 1 });
    assert.ok(bar.onTop(q));
    const b = createBarista(floor, {}, bar);
    b.step(0, [g]);
    b.order({ n: 1, item: 'soda', to: 'a' });
    let last: BaristaPose | null = null;
    live(b, [g], 0, 50, (r) => (last = r));
    assert.deepEqual(last!.things.find((k) => k.id === 'order-1')?.at, p);
  });
  it('looks over the counter at the guests when it works, and turns only a little for a greeting', () => {
    const b = createBarista(floor, {}, bar);
    b.step(0, [at('bar-1')]);
    b.greet('ali');
    let most = 0;
    live(b, [at('bar-1')], 0, 4, (p) => {
      if (p.clip === 'Staff_greet') most = Math.max(most, Math.abs(Math.atan2(Math.sin(p.rot + Math.PI / 2), Math.cos(p.rot + Math.PI / 2))));
    });
    assert.ok(most > 0.3 && most < 1.25, String(most));
  });
});

describe('house DJ', () => {
  const beat = { bpm: 124, beatAt: 0 };
  it('plays in time with the track: the clip stands at its beat', () => {
    const ms = 60_000 / beat.bpm;
    for (const n of [0, 1, 7, 15]) assert.ok(Math.abs(staff.inTime('Staff_dj', beat, n * ms) - n * 0.5) < 1e-6);
    assert.ok(staff.inTime('Staff_dj', beat, 16 * ms + 0.01) < 0.01);
    assert.ok(Math.abs(staff.inTime('Staff_dj_up', beat, 9 * ms) - 0.5) < 1e-6);
    assert.ok(staff.inTime('Staff_dj', beat, -3 * ms) >= 0);
  });
  it('gives the decks to a person at once and comes back when they are free', () => {
    const dj = staff.createHouseDj(false);
    let t = 100;
    const run = (seconds: number, taken: boolean) => {
      let p = dj.step(t, taken, beat, false);
      for (const end = t + seconds; t < end; t += 1 / 30) {
        p = dj.step(t, taken, beat, false);
        assert.ok(floor.open(p.x, p.z), `${p.x} ${p.z}`);
      }
      return p;
    };
    assert.equal(Math.hypot(run(2, false).x - staff.CLUB_DECKS.x), 0);
    const aside = run(5, true);
    assert.ok(Math.hypot(aside.x - staff.CLUB_ASIDE.x, aside.z - staff.CLUB_ASIDE.z) < 0.05);
    assert.equal(aside.clip, 'Staff_groove');
    const back = run(5, false);
    assert.ok(Math.hypot(back.x - staff.CLUB_DECKS.x, back.z - staff.CLUB_DECKS.z) < 0.05);
    assert.match(back.clip, /^Staff_dj/);
    assert.equal(staff.createHouseDj(true).step(0, true, beat, false).x, staff.CLUB_ASIDE.x);
  });
  it('raises a hand when the hall is asked for it, and changes between its movements', () => {
    assert.equal(staff.deckClip(beat, 0, true), 'Staff_dj_up');
    const seen = new Set(Array.from({ length: 8 }, (_, i) => staff.deckClip(beat, ((i * 16 + 1) * 60_000) / beat.bpm, false)));
    assert.equal(seen.size, 3);
  });
});

describe('doorman', () => {
  it('stands on open floor behind the desk and welcomes everybody once, one after the other', () => {
    assert.ok(floor.open(staff.DOORMAN_AT.x, staff.DOORMAN_AT.z));
    const d = staff.createDoorman();
    const guests = [{ id: 'a', x: 0, z: -7.6, seatId: null, sits: false }, { id: 'b', x: 2, z: -9, seatId: null, sits: false }];
    d.step(0, guests);
    for (const id of ['a', 'a', 'b']) d.greet(id);
    const said: string[] = [];
    let bows = 0;
    for (let t = 0; t < 20; t += 1 / 30) {
      const p = d.step(t, guests);
      if (p.hello && p.hello !== said[said.length - 1]) said.push(p.hello);
      if (p.clip === 'Staff_welcome') bows += 1;
      assert.deepEqual([p.x, p.z], [staff.DOORMAN_AT.x, staff.DOORMAN_AT.z]);
    }
    assert.deepEqual(said, ['a', 'b']);
    assert.ok(bows > 150 && bows < 190, String(bows));
    d.greet('a', true);
    assert.equal(d.step(21, guests).hello, 'a');
    // whoever has gone is not talked to
    assert.equal(d.step(22, []).hello, null);
  });
});

describe('movements and sound of the club', () => {
  it('has every movement in the file', () => {
    const file = readFileSync(new URL('../../../../assets/avatars/staff.glb', import.meta.url));
    const doc = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { animations: { name: string }[] };
    const names = new Set(doc.animations.map((a) => a.name));
    for (const n of ['Staff_shake', 'Staff_pour', 'Staff_dj', 'Staff_dj_ear', 'Staff_dj_up', 'Staff_groove', 'Staff_guard', 'Staff_ear', 'Staff_welcome']) assert.ok(names.has(n), n);
  });
  it('is muffled at the bar, in the booths and by the doors, and does not flicker on the line between', () => {
    for (const s of club.seats) assert.ok(farFromFloor(s, false), s.id);
    assert.ok(!farFromFloor({ x: 0, z: 0 }, true) && !farFromFloor(staff.CLUB_DECKS, true));
    assert.ok(farFromFloor({ x: 0, z: -7.6 }, false));
    assert.equal(farFromFloor({ x: 7, z: 0 }, false), false);
    assert.equal(farFromFloor({ x: 7, z: 0 }, true), true);
  });
  it('has both files of every track, the far one small', () => {
    for (const t of TRACKS) {
      const far = new URL(`../../../../public/media/club/far/${t.id}.m4a`, import.meta.url);
      assert.ok(existsSync(far) && existsSync(new URL(`../../../../public/media/club/${t.id}.m4a`, import.meta.url)), t.id);
      assert.ok(statSync(far).size < 900_000, t.id);
    }
  });
});
