import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { balloonsSim } from '../../games/balloons/engine/sim.ts';
import { copsrobbersSim } from '../../games/copsrobbers/engine/sim.ts';
import { dodgeballSim, teamsFor } from '../../games/dodgeball/engine/sim.ts';
import { forbiddenEngine } from '../../games/forbidden/engine/engine.ts';
import { giantballSim } from '../../games/giantball/engine/sim.ts';
import { hideseekSim } from '../../games/hideseek/engine/sim.ts';
import type { PartySim } from '../arena/party.ts';
import type { ArenaSettings } from '../arena/types.ts';
import { crewPlan } from '../crew.ts';

const SHORT: ArenaSettings = { minutes: 1, goals: 99, wins: 1, seconds: 60, hide: 15, size: 4, halves: 2, sides: 'split' };
const GAMES = [
  { sim: balloonsSim as unknown as PartySim, side: (s: unknown) => (s as { men: { team: number }[] }).men.map((m) => m.team) },
  { sim: giantballSim as unknown as PartySim, side: (s: unknown) => (s as { men: { team: number }[] }).men.map((m) => m.team) },
  { sim: dodgeballSim as unknown as PartySim, side: (s: unknown) => (s as { men: { team: number }[] }).men.map((m) => m.team) },
  { sim: copsrobbersSim as unknown as PartySim, side: (s: unknown) => (s as { men: { side: number }[] }).men.map((m) => m.side) },
  { sim: hideseekSim as unknown as PartySim, side: (s: unknown) => (s as { men: { side: number }[] }).men.map((m) => m.side) },
];
let seed = 7;
const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
/** Who plays with whom, whatever the sides are called. */
const split = (sides: readonly number[]) => sides.map((x) => (x === sides[0] ? 'a' : 'b')).join('');

describe('the plan of a match between groups', () => {
  it('is read only when it makes sense', () => {
    assert.deepEqual(crewPlan({ plan: '0001111' }, 7), [0, 0, 0, 1, 1, 1, 1]);
    assert.deepEqual(crewPlan({ plan: '01' }, 1), [0, 1]);
    for (const plan of ['0000', '1111', '000001', '00011112', '000011110', '', 7, undefined]) assert.equal(crewPlan({ plan } as never, 2), null, String(plan));
    assert.equal(crewPlan({ plan: '0011' }, 5), null, 'more people than seats');
  });

  for (const { sim, side } of GAMES) {
    it(`${sim.id}: groups stay together, for every start`, () => {
      const first = new Set<number>();
      for (let n = 0; n < 40; n += 1) {
        // people of both groups in a mixed order, then two computers
        const settings = { ...SHORT, plan: '01001101' };
        const s = sim.create(settings, sim.seats(settings, 6), n * 7919, 6);
        assert.equal(split(side(s)), 'abaabbab');
        first.add(side(s)[0]!);
      }
      // games with two different sides draw who begins as what
      assert.equal(first.size, sim.id === 'copsrobbers' || sim.id === 'hideseek' ? 2 : 1);
    });

    it(`${sim.id}: three against four has seven seats, plays to the end and names a side`, () => {
      const settings = { ...SHORT, plan: '0001111' };
      const seats = sim.seats(settings, 7);
      assert.equal(seats, 7);
      const s = sim.create(settings, seats, 4711, 7);
      const memory = Array.from({ length: seats }, () => ({}));
      let steps = 0;
      while (!sim.over(s) && steps < 30 * 60 * 14) {
        sim.step(s, memory.map((m, i) => sim.bot(s, i, 'medium', m, rand)));
        if (steps % 150 === 0) for (let i = -1; i < seats; i += 1) assert.equal(sim.places(sim.view(s, i)).length, 7);
        steps += 1;
      }
      assert.ok(sim.over(s), `${steps} steps`);
      const r = sim.result(s);
      assert.equal(r.score.length, 7);
      assert.ok(r.score.every((x) => Number.isInteger(x) && x >= 0));
      if (r.side!.length > 0) assert.ok(['0,1,2', '3,4,5,6'].includes([...r.side!].toSorted().join()), String(r.side));
    });
  }

  it('the page of the results of Yakan Top names the same teams', () => {
    assert.deepEqual(teamsFor({ plan: '0001111' }, 7, 5), [0, 0, 0, 1, 1, 1, 1]);
    assert.deepEqual(teamsFor({ sides: 'versus' }, 4, 2), [0, 1, 0, 1]);
  });

  it('Yasak Kelime: groups stay together; a side that is too small is mixed as always', () => {
    const p = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    for (let n = 0; n < 20; n += 1) {
      const s = forbiddenEngine.init(p, { lang: 'tr', plan: '0001111' }, { now: 0, rand }).state;
      assert.deepEqual(s.teams.map((x) => x.toSorted().join('')), ['abc', 'defg']);
    }
    const few = forbiddenEngine.init(p.slice(0, 4), { lang: 'tr', plan: '0111' }, { now: 0, rand }).state;
    assert.deepEqual(few.teams.map((x) => x.length), [2, 2]);
  });
});
