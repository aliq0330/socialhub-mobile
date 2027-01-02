import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { HZ, type Input } from '../../../kit/arena/types.ts';
import { headballDefinition } from '../definition.ts';
import { GUST, PLACE_IDS, WARN, pitchOf, windOf } from '../engine/places.ts';
import { BTN, headballSim as sim, type HeadState } from '../engine/sim.ts';

const START = { pick: 'off', extras: 'off', goals: 99, length: 150 };
const still: readonly Input[] = [[0], [0]];
/** A match that is being played, both players out of the way of the ball. */
function begin(map: string, seed = 3): HeadState {
  const s = sim.create({ ...START, map }, seed);
  while (s.hold > 0) sim.step(s, still);
  s.men[0].x = -1; s.men[1].x = 1;
  return s;
}
const run = (s: HeadState, n: number, input: readonly Input[] = still) => { for (let i = 0; i < n; i += 1) sim.step(s, input); };

describe('the four pitches', () => {
  it('are the choices of the room, and a surprise is the same on every phone', () => {
    const field = headballDefinition.settings.find((f) => f.key === 'map');
    assert.deepEqual(field?.kind === 'choice' && field.options, ['surprise', ...PLACE_IDS]);
    assert.equal(pitchOf({ map: 'surprise', match: 'abc' }), pitchOf({ map: 'surprise', match: 'abc' }));
    const seen = new Set(Array.from({ length: 60 }, (_, i) => pitchOf({ map: 'surprise', match: `m${i}` })));
    assert.deepEqual([...seen].sort(), [...PLACE_IDS].sort());
    assert.equal(pitchOf({}), 'stadium', 'a room from before plays in the stadium');
  });

  it('street: the wire swallows most of the speed', () => {
    const back = (map: string) => { const s = begin(map); s.ball = [4.6, 4, 9, 0]; run(s, 6); return -s.ball[2]; };
    assert.ok(back('street') > 0 && back('street') < back('stadium') * 0.5, `${back('street')} ${back('stadium')}`);
  });

  it('winter: feet take longer to stop, the ball jumps lower', () => {
    const slide = (map: string) => { const s = begin(map); s.ball = [0, 6, 0, 0]; run(s, 20, [[BTN.left], [0]]); const x = s.men[0].x; s.ball = [0, 6, 0, 0]; run(s, 20); return x - s.men[0].x; };
    assert.ok(slide('winter') > slide('stadium') * 1.8, `${slide('winter')} ${slide('stadium')}`);
    const jump = (map: string) => { const s = begin(map); s.men[0].x = -4; s.men[1].x = 4; s.ball = [0, 3, 0, -6]; let top = 0; let down = false; for (let i = 0; i < 90; i += 1) { sim.step(s, still); if (s.ball[1] < 0.5) down = true; if (down) top = Math.max(top, s.ball[1]); } return top; };
    assert.ok(jump('winter') < jump('stadium') * 0.75, `${jump('winter')} ${jump('stadium')}`);
  });

  it('roof: every gust is announced, moves only what flies, and the next comes from the other side', () => {
    const s = begin('roof');
    const gusts: number[] = [];
    for (let i = 0; i < 60 * HZ && !s.won; i += 1) {
      s.ball = [0, 3, 0, 0]; // held in the air
      const before = s.air![0];
      sim.step(s, still);
      if (Math.abs(before) === 2 && Math.abs(s.air![0]) === 1) { gusts.push(s.air![0]); assert.equal(before, s.air![0] * 2, 'the next side was already known'); assert.equal(windOf(s).push, 0, 'first the flag'); }
    }
    assert.ok(gusts.length >= 4, `${gusts}`);
    gusts.slice(1).forEach((g, i) => assert.equal(g, -gusts[i]!));
    const blown = (y: number) => { const q = begin('roof'); q.men[0].x = -4; q.men[1].x = 4; q.air = [1, GUST - WARN - 40]; q.ball = [0, y, 0, 0]; run(q, 20); return q.ball[2]; };
    assert.ok(blown(5) > 0.7, `${blown(5)}`);
    assert.ok(Math.abs(blown(0.3)) < 0.2, `${blown(0.3)}`);
  });

  it('a state of an older server plays on as in the stadium', () => {
    const s = begin('stadium');
    delete s.at; delete s.air;
    run(s, 200);
    assert.ok(Number.isFinite(s.ball[0]));
  });

  it('is fair: neither side wins more often on any pitch', () => {
    for (const map of PLACE_IDS) {
      let left = 0; let games = 0;
      for (let seed = 1; seed <= 24; seed += 1) {
        const s = sim.create({ ...START, map, length: 60, goals: 5 }, seed * 977);
        let q = seed * 31337;
        const rand = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
        const memory = [{}, {}];
        while (s.won === null) sim.step(s, [sim.bot(s, 0, 'hard', memory[0]!, rand), sim.bot(s, 1, 'hard', memory[1]!, rand)]);
        if (s.won !== -1) { games += 1; if (s.won === 0) left += 1; }
      }
      assert.ok(games >= 18, `${map}: matches end with a winner (${games})`);
      assert.ok(left / games > 0.25 && left / games < 0.75, `${map}: ${left} of ${games}`);
    }
  });
});
