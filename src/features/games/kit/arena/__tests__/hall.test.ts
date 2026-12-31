import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { balloonsSim } from '../../../games/balloons/engine/sim.ts';
import { copsrobbersSim } from '../../../games/copsrobbers/engine/sim.ts';
import { dodgeballSim } from '../../../games/dodgeball/engine/sim.ts';
import { dragonSim } from '../../../games/dragon/engine/sim.ts';
import { giantballSim } from '../../../games/giantball/engine/sim.ts';
import { hideseekSim } from '../../../games/hideseek/engine/sim.ts';
import { korebeSim } from '../../../games/korebe/engine/sim.ts';
import { starshipSim } from '../../../games/starship/engine/sim.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { PartyMatch, type PartySim } from '../party.ts';

/* How a hall begins (docs/GAME-HALLS.md): the server writes the seats into the settings, with or without the computer (`_hall_start`). */
const TEAMS = [balloonsSim, copsrobbersSim, dodgeballSim, giantballSim, hideseekSim] as unknown as PartySim[];
const NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const plan = (n: number): string => Array.from({ length: n }, (_, i) => i % 2).join('');

/** Plays a while with every person's hands led, so an empty or odd side would show. */
function run(sim: PartySim, settings: Record<string, unknown>, people: number, steps = 900): PartyMatch {
  const names = NAMES.slice(0, people);
  const m = new PartyMatch(sim, settings, names, 9, 0, seeded(4));
  names.forEach((p, n) => m.join(p, '', () => {}, 0));
  const memory = names.map(() => ({}));
  const rand = seeded(8);
  let now = 0;
  for (let i = 1; i <= steps && !m.result; i += 1) {
    names.forEach((_, n) => m.input(n, i, [sim.bot(m.state, n, 'medium', memory[n]!, rand)]));
    m.tick((now += 1000 / 60)); m.tick((now += 1000 / 60));
  }
  return m;
}
const men = (m: PartyMatch): { x: number; z: number }[] => (m.state as { men: { x: number; z: number }[] }).men;

describe('a hall begins without the computer', () => {
  for (const sim of TEAMS) {
    it(`${sim.id}: two to eight people, as even as it goes`, () => {
      for (const n of [2, 3, 5, 7, 8]) {
        const settings = { plan: plan(n) };
        assert.equal(sim.seats(settings, n), n, `${n} people, ${n} figures`);
        const m = run(sim, settings, n, n === 5 ? 900 : 120);
        const sides = Array.from({ length: n }, (_, i) => sim.sideOf!(m.state, i));
        const one = sides.filter((s) => s === sides[0]).length;
        assert.ok(Math.abs(n - 2 * one) <= 1, `${n}: ${sides.join('')}`);
        assert.equal(men(m).length, n);
        assert.ok(men(m).every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)));
      }
    });
    it(`${sim.id}: with it, every place is taken and the people are on both sides`, () => {
      for (const n of [2, 3, 5]) {
        assert.equal(sim.seats({ plan: plan(8) }, n), 8);
        const m = run(sim, { plan: plan(8) }, n, 30);
        assert.equal(new Set(Array.from({ length: n }, (_, i) => sim.sideOf!(m.state, i))).size, 2, `${n} people`);
      }
    });
  }
  for (const [sim, least, bots] of [[korebeSim, 4, 5], [starshipSim, 5, 7], [dragonSim, 2, 8]] as unknown as [PartySim, number, number][]) {
    it(`${sim.id}: from ${least} people on; with the computer ${bots} figures`, () => {
      for (let n = least; n <= 7; n += 1) {
        assert.equal(sim.seats({ company: n }, n), n);
        assert.equal(men(run(sim, { company: n }, n, n === least ? 900 : 60)).length, n);
      }
      assert.equal(sim.seats({ company: bots }, 2), bots);
    });
  }
});
