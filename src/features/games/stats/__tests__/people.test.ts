import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { balloonsSim } from '../../games/balloons/engine/sim.ts';
import { copsrobbersSim } from '../../games/copsrobbers/engine/sim.ts';
import { dodgeballSim } from '../../games/dodgeball/engine/sim.ts';
import { giantballSim } from '../../games/giantball/engine/sim.ts';
import { hideseekSim } from '../../games/hideseek/engine/sim.ts';
import { korebeSim } from '../../games/korebe/engine/sim.ts';
import { PartyMatch, type PartySim } from '../../kit/arena/party.ts';
import { readResult } from '../../kit/arena/referee.ts';
import type { Input } from '../../kit/arena/types.ts';
import { seeded } from '../../referee/__tests__/support.ts';

const PARTIES = Object.fromEntries([balloonsSim, copsrobbersSim, dodgeballSim, giantballSim, hideseekSim, korebeSim].map((s) => [s.id, s as unknown as PartySim]));

/** The counter of a game and its twin for what happened between people (docs/GAME-STATS.md). */
const TWINS: Record<string, Record<string, string>> = {
  dodgeball: { hits: 'manhits', catches: 'mancatches' }, balloons: { pops: 'manpops', outs: 'manouts' }, hideseek: { found: 'manfound', caught: 'mancaught' },
  copsrobbers: { caught: 'mancaught', jails: 'manjails' }, giantball: { tackles: 'mantackles' }, korebe: { caught: 'mancaught', held: 'manheld' },
};

function play(id: string, people: number, seed: number) {
  const sim = PARTIES[id]!;
  const seats = sim.seats({}, people);
  const s = sim.create({}, seats, seed, people);
  const rand = seeded(seed);
  const memory = Array.from({ length: seats }, () => ({}));
  for (let i = 0; i < 30 * 60 * 12 && !sim.over(s); i += 1) sim.step(s, memory.map((m, seat): Input => sim.bot(s, seat, 'hard', m, rand)));
  return sim.result(s).stats;
}
const sum = (list: number[] | undefined) => (list ?? []).reduce((a, b) => a + b, 0);

describe('statistics: what people do to people', () => {
  for (const [id, twins] of Object.entries(TWINS)) {
    it(`${id}: all of it when everybody is a person, nothing when one is alone, never more than everything`, () => {
      const all = play(id, PARTIES[id]!.seats({}, 1), 5);
      for (const [key, twin] of Object.entries(twins)) assert.deepEqual(all[twin], all[key], `${key} among people`);
      assert.ok(Object.keys(twins).some((k) => sum(all[k]) > 0), 'something happened at all');
      const alone = play(id, 1, 5);
      for (const twin of Object.values(twins)) assert.equal(sum(alone[twin]), 0, `${twin} alone`);
      const some = play(id, 3, 6);
      for (const [key, twin] of Object.entries(twins)) some[twin]!.forEach((n, i) => assert.ok(n <= some[key]![i]! && (i < 3 || n === 0), `${twin} of seat ${i}`));
      assert.ok(Object.keys(all).length <= 12, 'the referee reads twelve');
    });
  }

  it('the result says who stood on which side, and the referee reads it', () => {
    const sim = PARTIES.dodgeball!;
    const m = new PartyMatch(sim, {}, ['a', 'b'], 9, 0, seeded(2));
    m.join('a', '', () => {}, 0);
    m.join('b', '', () => {}, 0);
    for (let i = 0; i < 90_000 && !m.result; i += 1) m.tick(i * 17);
    const read = readResult(JSON.parse(JSON.stringify(m.result)), m.result!.score.length)!;
    assert.equal(read.sides?.length, 8);
    assert.notEqual(read.sides![0], read.sides![1]);
    assert.ok(read.stats.manhits);
    assert.equal(readResult({ ...m.result, sides: [0, 'x'] }, 8)!.sides, undefined);
  });
});
