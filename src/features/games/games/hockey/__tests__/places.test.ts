import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { HZ } from '../../../kit/arena/types.ts';
import { CLUBS, CLUB, FAST, MARK_MOST, PLACES, jellyAt, type Place } from '../engine/places.ts';
import { COUNT_IN, HALF, MALLET, PUCK, hockeySim as sim, malletSize, matchPoint, type HockeyState } from '../engine/sim.ts';

/** A match whose puck may move at once; the hands stay out of its way at the far corners. */
const AWAY = [[400, 850, 0], [-400, -850, 0]] as const;
function open(map: Place, puck: [number, number, number, number]): HockeyState {
  const s = sim.create({ map, extras: 'off' }, 1);
  for (let i = 0; i < COUNT_IN; i += 1) sim.step(s, AWAY);
  s.pucks = [puck];
  return s;
}
const run = (s: HockeyState, n: number) => { for (let i = 0; i < n; i += 1) sim.step(s, AWAY); return s; };
const speed = (s: HockeyState) => Math.hypot(s.pucks[0]![2], s.pucks[0]![3]);

describe('hockey: four tables', () => {
  it('a room from before the choice is in the arcade, a surprise is the same for everybody', () => {
    assert.equal(sim.create({}, 1).place, 'arcade');
    const got = new Set<string>();
    for (let i = 0; i < 40; i += 1) { const a = sim.create({ map: 'surprise', match: `m${i}` }, 1).place; assert.equal(a, sim.create({ map: 'surprise', match: `m${i}` }, 7).place); got.add(a); }
    assert.equal(got.size, PLACES.length);
  });
  it('lake: an old scratch slows the puck, the line being drawn does not', () => {
    const clear = run(open('lake', [-0.3, 0, 1.2, 0]), 20);
    const s = open('lake', [-0.3, 0, 1.2, 0]);
    for (let i = 0; i < 20; i += 1) s.marks.push([-300 + i * 22, 0, 0]);
    run(s, 20);
    assert.ok(speed(s) < speed(clear) * 0.8);
    assert.ok(Math.abs(speed(clear) - 1.2 * (1 - 0.22 / HZ) ** 20) < 1e-6);
    run(s, 600);
    assert.ok(s.marks.length <= MARK_MOST);
  });
  it('orbit: the planet bends the way towards itself', () => {
    assert.ok(Math.abs(run(open('arcade', [0.2, -0.6, 0, 1.1]), 40).pucks[0]![0] - 0.2) < 1e-9);
    assert.ok(run(open('orbit', [0.2, -0.6, 0, 1.1]), 40).pucks[0]![0] < 0.18);
  });
  it('deep: a board with a jellyfish throws the puck back faster', () => {
    const s = open('deep', [0.3, 0, 0.8, 0]);
    s.pucks[0]![1] = jellyAt(0, s.k + 8);
    run(s, 16);
    assert.ok(s.pucks[0]![2] < -1.2);
    assert.ok(run(open('arcade', [0.3, 0.05, 0.8, 0]), 16).pucks[0]![2] > -0.75);
  });
});

describe('hockey: mallets and the fast puck', () => {
  it('a mallet is chosen before the first whistle and stays', () => {
    const s = sim.create({}, 1);
    sim.step(s, [[0, 620, 3], [0, -620, 2]]);
    assert.deepEqual(s.club, [3, 2]);
    assert.equal(malletSize(s, 0), MALLET * CLUB[3]!.size);
    for (let i = 0; i < COUNT_IN + 5; i += 1) sim.step(s, [[0, 620, 1], [0, -620, 2]]);
    sim.step(s, [[0, 620, 0], [0, -620, 0]]);
    assert.deepEqual(s.club, [1, 2]);
    assert.deepEqual(sim.clean([1, 2]), [1, 2, 0]);
  });
  it('three saves in a row load one shot that flies faster', () => {
    const s = open('arcade', [0, 0, 0, 0]);
    const inputs = [[0, 780, 0], [-400, -850, 0]] as const;
    for (let i = 0; i < 60; i += 1) sim.step(s, inputs);
    for (let n = 0; n < 3; n += 1) { assert.equal(s.fast[0], 0); s.last = 1; s.pucks = [[0, 0.78 - MALLET - PUCK - 0.03, 0, 2.2]]; for (let i = 0; i < 6; i += 1) sim.step(s, inputs); }
    assert.equal(s.saves[0], 3);
    assert.equal(s.fast[0], 1);
    s.pucks = [[0, 0.78 - MALLET - PUCK - 0.03, 0, 2.2]];
    for (let i = 0; i < 6; i += 1) sim.step(s, inputs);
    assert.equal(s.fast[0], 0);
    assert.ok(speed(s) > s.top * (FAST - 0.05));
  });
  it('no mallet wins by itself', () => {
    for (let c = 1; c < CLUBS.length; c += 1) {
      let won = 0;
      for (let seed = 1; seed <= 60; seed += 1) {
        const s = sim.create({ map: PLACES[seed % 4]!, goals: 5, length: 90 }, seed);
        let r = seed * 977;
        const rand = () => { r = (r * 48271) % 2147483647; return r / 2147483647; };
        const [a, b] = [{ club: c } as Record<string, number>, { club: 0 } as Record<string, number>];
        while (s.won === null) sim.step(s, [sim.bot(s, 0, 'hard', a, rand), sim.bot(s, 1, 'hard', b, rand)]);
        if (s.won === 0) won += 1;
      }
      assert.ok(won >= 17 && won <= 43, `${CLUBS[c]}: ${won} of 60`);
    }
  });
  it('says when the next goal may end it, and keeps every puck on the table', () => {
    const s = open('deep', [0.1, 0.1, 3, 2]);
    assert.equal(matchPoint(s), false);
    s.score = [s.goals - 1, 0];
    assert.equal(matchPoint(s), true);
    for (let i = 0; i < 400; i += 1) { sim.step(s, AWAY); for (const p of s.pucks) assert.ok(Math.abs(p[0]) <= HALF.x && Math.abs(p[1]) <= HALF.z + 2 * PUCK); }
  });
});
