import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../../world/engine/layouts/index.ts';
import { ARCADE_TABLES } from '../../world/engine/layouts/arcade.ts';
import { findPath, isOpen } from '../../world/engine/pathfinding.ts';
import type { WorldLayout } from '../../world/engine/types.ts';
import { createBarista, standFor, type Barista, type BaristaPose, type Counter, type Guest, type Order } from '../engine/barista.ts';
import { createDoorman } from '../engine/clubStaff.ts';
import { TREATS } from '../engine/treats.ts';
import { arrivals, ARCADE_COUNTER, ARCADE_SERVE_AT, CINEMA_COUNTER, HOST_AT, TICKETS_AT } from '../engine/venueStaff.ts';

const all = [...(BUILT_IN_LAYOUTS as unknown as Iterable<WorldLayout>)];
const layout = (id: string) => all.find((l) => l.venueId === id)!;
const arcade = layout('game-arcade');
const cinema = layout('cinema-hall');
const wedding = layout('wedding-registry-office');
const floorOf = (l: WorldLayout) => ({ path: (a: { x: number; z: number }, b: { x: number; z: number }) => findPath(l, a, b), open: (x: number, z: number) => isOpen(l, x, z) });
const free = (l: WorldLayout, p: { x: number; z: number }) => l.colliders.every((c) => p.x < c.minX || p.x > c.maxX || p.z < c.minZ || p.z > c.maxZ);
const at = (l: WorldLayout, seatId: string): Guest => {
  const s = l.seats.find((q) => q.id === seatId)!;
  return { id: 'ali', x: s.x, z: s.z, seatId, sits: true };
};
function live(b: Barista, guests: readonly Guest[], from: number, seconds: number, see: (p: BaristaPose, t: number) => void): void {
  for (let t = from; t < from + seconds; t += 1 / 30) see(b.step(t, guests), t);
}
/** One order for this guest: where they walk, how long it takes, where it ends. */
function serve(l: WorldLayout, counter: Counter, g: Guest, item: 'popcorn' | 'soda' | 'coffee'): { at: number; thing: unknown; sounds: string[]; carried: boolean } {
  const served: Order[] = [];
  const sounds: string[] = [];
  const b = createBarista(floorOf(l), { served: (o) => served.push(o), sound: (s) => sounds.push(s) }, counter);
  live(b, [g], 0, 3, () => undefined);
  sounds.length = 0;
  b.order({ n: 1, item, to: 'ali' });
  let last: BaristaPose | null = null;
  let when = 0;
  let carried = false;
  live(b, [g], 3, 110, (p, now) => {
    assert.ok(counter.behind(p) || free(l, p), `stands in something at ${p.x.toFixed(2)},${p.z.toFixed(2)}`);
    if (last) assert.ok(Math.hypot(p.x - last.x, p.z - last.z) <= counter.walk / 30 + 0.03, 'jumps');
    carried ||= p.clip === 'Staff_carry_walk';
    if (served.length && !when) when = now - 3;
    last = p;
  });
  assert.equal(served.length, 1);
  assert.ok(counter.behind(last!), 'back behind the counter');
  assert.equal(b.busy, false);
  return { at: when, thing: last!.things.find((t) => t.id === 'order-1')?.at, sounds, carried };
}

describe('the snack bar of the arcade', () => {
  it('knows the card tables of the hall and serves in reach of who sits there', () => {
    for (const [id, p] of Object.entries(ARCADE_SERVE_AT)) {
      const s = arcade.seats.find((q) => q.id === id);
      assert.ok(s, id);
      assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 1.4, `${id} ${Math.hypot(p.x - s.x, p.z - s.z)}`);
      assert.ok((p.x - s.x) * Math.sin(s.rot) + (p.z - s.z) * Math.cos(s.rot) > 0.25, `${id} is not in front`);
    }
    assert.equal(Object.keys(ARCADE_SERVE_AT).filter((k) => k.startsWith('table-')).length, ARCADE_TABLES.length * 4);
  });
  it('finds a place to stand at every table, also when all other chairs of it are taken', () => {
    for (const [id, p] of Object.entries(ARCADE_SERVE_AT)) {
      if (id.startsWith('bar')) continue;
      const others = arcade.seats.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2.4);
      const stand = standFor(floorOf(arcade), p, ARCADE_COUNTER.door(p), others);
      assert.ok(stand, id);
      assert.ok(findPath(arcade, ARCADE_COUNTER.door(p), stand), `${id}: no way`);
    }
  });
  it('leaves the counter through its open end', () => {
    const out = ARCADE_COUNTER.exit(ARCADE_COUNTER.start, { x: -12, z: -9 });
    const end = out[out.length - 1]!;
    assert.ok(floorOf(arcade).open(end.x, end.z));
    assert.ok(!ARCADE_COUNTER.behind(end));
  });
  for (const id of Object.keys(ARCADE_SERVE_AT)) {
    it(`brings popcorn to ${id}`, () => {
      const r = serve(arcade, ARCADE_COUNTER, at(arcade, id), 'popcorn');
      assert.deepEqual(r.thing, ARCADE_SERVE_AT[id]);
      assert.equal(r.carried, true);
      assert.ok(r.at > 4 && r.at < 45, `served after ${r.at}`);
    });
  }
  it('puts it on the counter for who races or plays on the stage', () => {
    for (const id of ['race-1', 'match-1']) assert.equal((serve(arcade, ARCADE_COUNTER, at(arcade, id), 'soda').thing as { y: number }).y, 1.08);
  });
});

describe('the snack bar of the cinema', () => {
  it('has everything ready on the counter, also for who sits in the hall, and never leaves it', () => {
    for (const g of [at(cinema, 'row-1-1'), { id: 'ali', x: 7.2, z: -10, seatId: null, sits: false }]) {
      const r = serve(cinema, CINEMA_COUNTER, g, 'popcorn');
      const p = r.thing as { x: number; y: number; z: number };
      assert.equal(p.y, 1.07);
      assert.ok(r.at < 14, `ready after ${r.at}`);
      assert.deepEqual(r.sounds.slice(0, 2), ['pop', 'cup']);
    }
  });
  it('makes everything that is sold there', () => {
    for (const [venue, counter] of [['game-arcade', ARCADE_COUNTER], ['cinema-hall', CINEMA_COUNTER]] as const) for (const item of TREATS[venue]!) assert.ok(counter.make(item).length > 0);
  });
});

describe('who welcomes at the entrance', () => {
  it('greets once, when somebody is near, and again only after they were away', () => {
    const known = new Set<string>();
    const ali = (z: number): Guest => ({ id: 'ali', x: -8.4, z, seatId: null, sits: false });
    // in the hall behind the wall, then in the foyer, out of reach, near again, gone, back
    assert.deepEqual([-6, -8.6, -4, -9].map((z) => arrivals(TICKETS_AT, 3.6, [ali(z)], known).length), [0, 1, 0, 0]);
    assert.deepEqual(arrivals(TICKETS_AT, 3.6, [], known), []);
    assert.deepEqual(arrivals(TICKETS_AT, 3.6, [ali(-9)], known), ['ali']);
    for (const q of wedding.spawnPoints) assert.ok(Math.hypot(q.x - HOST_AT.x, q.z - HOST_AT.z) < 7);
    for (const q of cinema.spawnPoints) assert.ok(Math.hypot(q.x - TICKETS_AT.x, q.z - TICKETS_AT.z) > 3.6);
  });
  it('stands on open floor and looks at who comes in', () => {
    for (const [l, p] of [[cinema, TICKETS_AT], [wedding, HOST_AT]] as const) assert.ok(free(l, p), l.venueId);
    // whoever comes in has the host before their eyes, and the runner stays free
    for (const q of wedding.spawnPoints) assert.ok((HOST_AT.x - q.x) * Math.sin(q.rot) + (HOST_AT.z - q.z) * Math.cos(q.rot) > 3);
    assert.ok(Math.abs(HOST_AT.x) > 1);
    const host = createDoorman(HOST_AT, false);
    const guest: Guest = { id: 'ali', x: 0, z: -7.8, seatId: null, sits: false };
    host.step(0, [guest]);
    host.greet('ali');
    let hello = false;
    for (let t = 0; t < 30; t += 1 / 30) {
      const p = host.step(t, [guest]);
      assert.deepEqual([p.x, p.z], [HOST_AT.x, HOST_AT.z]);
      assert.notEqual(p.clip, 'Staff_ear');
      hello ||= p.hello === 'ali' && p.clip === 'Staff_welcome';
    }
    assert.ok(hello);
  });
});

it('the counters stand where the scenes build them', () => {
  const scene = (f: string) => readFileSync(new URL(`../../../../tools/venues/scenes/${f}.py`, import.meta.url), 'utf8');
  assert.ok(scene('game_arcade').includes("S.box('panel', 13.0, 0, 7.9, .7, 1.02, 4.6)"));
  assert.ok(scene('cinema_hall').includes("S.box('walnut', 8.7, .1, -10.6, 1.0, .92, 4.3, turn=True)"));
  assert.ok(scene('cinema_hall').includes("S.prop('officechair', -9.5, z, 90)"));
});
