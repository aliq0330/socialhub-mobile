import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { BLOCKS, BODY, FLOOR, settle } from '../engine/hall.ts';
import { BTN, HZ, POINTS, TIME, WHO, korebeSim as sim, type State } from '../engine/sim.ts';
import { heading } from '../../../kit/physics/num.ts';

const RULES = { minutes: 3 };
const all = (s: State, i: Input = [0, 0, 0]): Input[] => s.men.map(() => i);
function play(seed: number, level: BotLevel, each?: (s: State) => void, settings: Record<string, string | number> = RULES): State {
  const s = sim.create(settings, 7, seed);
  const rand = seeded(seed);
  const memory = s.men.map(() => ({}));
  for (let k = 0; k < HZ * 700 && !sim.over(s); k += 1) { sim.step(s, s.men.map((_, i) => sim.bot(s, i, level, memory[i]!, rand))); each?.(s); }
  return s;
}
/** A match in which everybody has spread out and the blindfolded one stands in the open. */
function ready(): State {
  const s = sim.create(RULES, 7, 3);
  for (let i = 0; i < TIME.intro + 1; i += 1) sim.step(s, all(s));
  assert.equal(s.ph, 'play');
  Object.assign(s.men[s.ebe]!, { x: 0, z: 3, r: 0 });
  s.men.forEach((p, i) => { if (i !== s.ebe) Object.assign(p, { x: -5 + i * 0.7, z: -3.6 }); });
  return s;
}
const runner = (s: State): number => (s.ebe + 1) % 7;

describe('körebe: the rules', () => {
  it('a whole match of computers ends in time, everybody stays on the floor, and it plays the same again', () => {
    const one = play(5, 'medium', (s) => {
      for (const p of s.men) {
        assert.ok(Math.abs(p.x) <= FLOOR.x + 0.02 && p.z >= FLOOR.back - 0.02 && p.z <= FLOOR.front + 0.02);
        assert.ok(p.r >= -3.15 && p.r <= 3.15 && Number.isInteger(p.score));
      }
    });
    assert.ok(sim.over(one));
    assert.ok(one.k <= 3 * 60 * HZ + TIME.guess + TIME.reveal);
    assert.deepEqual(play(5, 'medium'), one);
    const r = sim.result(one);
    assert.equal(r.score.length, 7);
    for (const v of Object.values(r.stats)) assert.equal(v.length, 7);
  });
  it('the blindfold goes round: catches happen at every level, nobody wears it for the whole match', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let catches = 0;
      for (let seed = 1; seed <= 6; seed += 1) {
        const s = play(seed, level);
        catches += s.men.reduce((n, p) => n + p.got, 0);
        assert.ok(Math.max(...s.men.map((p) => p.blind)) < 3 * 60 * HZ * 0.8, level);
      }
      assert.ok(catches >= 12, `${level} ${catches}`);
    }
  });
  it('a lunge catches who is in front of the hands, not who is behind them', () => {
    for (const [side, held] of [[1, true], [-1, false]] as const) {
      const s = ready();
      const i = runner(s);
      Object.assign(s.men[i]!, { x: 0, z: 3 + side * 0.95 });
      const go = all(s);
      go[s.ebe] = [0, 0, BTN.main];
      for (let n = 0; n < TIME.lunge && s.ph === 'play'; n += 1) sim.step(s, go);
      assert.equal(s.ph === 'guess', held);
      if (held) assert.equal(s.grab!.seat, i); else assert.ok(s.men[s.ebe]!.stun > 0, 'a miss costs a moment');
    }
  });
  it('the right name passes the blindfold on, a wrong one frees the caught one for a while', () => {
    for (const right of [true, false]) {
      const s = ready();
      const old = s.ebe;
      const i = runner(s);
      Object.assign(s.men[i]!, { x: 0, z: 3.3 });
      sim.step(s, all(s));
      assert.equal(s.ph, 'guess');
      assert.equal(new Set(s.grab!.options).size, 3);
      assert.ok(s.grab!.options.includes(i) && !s.grab!.options.includes(old));
      for (let n = 0; n < 20; n += 1) sim.step(s, all(s));
      const say = all(s);
      say[old] = [0, 0, (s.grab!.options.findIndex((o) => (o === i) === right) + 1) << 5];
      sim.step(s, say);
      assert.equal(s.ph, 'reveal');
      assert.equal(s.grab!.right, right);
      for (let n = 0; n < TIME.reveal; n += 1) sim.step(s, all(s));
      assert.equal(s.ebe, right ? i : old);
      assert.equal(s.ph, right ? 'intro' : 'play');
      assert.ok(s.men[right ? old : i]!.safe > 0);
      if (right) assert.ok(s.men[old]!.score >= POINTS.catch + POINTS.right);
    }
  });
  it('saying nothing counts as wrong', () => {
    const s = ready();
    Object.assign(s.men[runner(s)]!, { x: 0, z: 3.3 });
    for (let n = 0; n < TIME.guess + 2; n += 1) sim.step(s, all(s));
    assert.equal(s.ph, 'reveal');
    assert.equal(s.grab!.right, false);
  });
  it('sneaking is silent, running is heard, a clap is heard further and brings points', () => {
    const heard = (buttons: number, x: number): number => {
      const s = ready();
      const i = runner(s);
      Object.assign(s.men[i]!, { x, z: 3.4, r: 0 });
      s.men[s.ebe]!.x = 0;
      const go = all(s);
      go[i] = [0, -100, buttons];
      for (let n = 0; n < 25; n += 1) sim.step(s, go);
      return s.heard.length;
    };
    assert.equal(heard(BTN.sneak, 2.4), 0);
    assert.ok(heard(BTN.run, 2.4) > 0);
    assert.equal(heard(0, 5.9), 0, 'walking fades with the distance');
    assert.ok(heard(BTN.main | BTN.sneak, 5.9) > 0);
  });
  it('touching pays, and only within reach', () => {
    const s = ready();
    const i = runner(s);
    Object.assign(s.men[i]!, { x: 1.1, z: 3 });
    const before = s.men[i]!.score;
    const go = all(s);
    go[i] = [0, 0, BTN.main];
    sim.step(s, go);
    assert.equal(s.men[i]!.touch, 1);
    assert.ok(s.men[i]!.score >= before + POINTS.touch);
  });
  it('breath runs out and comes back', () => {
    const s = ready();
    const i = runner(s);
    let slowed = false;
    for (let n = 0; n < HZ * 8; n += 1) { const go = all(s); go[i] = [n % 60 < 30 ? 100 : -100, 0, BTN.run]; sim.step(s, go); if (s.men[i]!.puff) slowed = true; }
    assert.ok(slowed);
    for (let n = 0; n < HZ * 6; n += 1) sim.step(s, all(s));
    assert.ok(s.men[i]!.st > 0.95 && s.men[i]!.puff === 0);
  });
  it('refuses inputs that are not one', () => {
    for (const bad of [null, 1, {}, [], [0, 0], [0, 0, 0, 0], ['1', 0, 0], [NaN, 0, 0], [0.5, 0, 0], [101, 0, 0], [0, -101, 0], [0, 0, 128], [0, 0, -1]]) assert.equal(sim.clean(bad), null, JSON.stringify(bad));
    assert.deepEqual(sim.clean([100, -100, 31]), [100, -100, 31]);
  });
  it('fills the hall to seven, or to the company that was chosen', () => {
    assert.equal(sim.seats({}, 2), 7);
    assert.equal(sim.seats({ company: 5 }, 2), 5);
    assert.equal(sim.seats({ company: 5 }, 6), 6);
    assert.equal(sim.seats({ company: 99 }, 2), 7);
  });
  it('every place in the hall can be left again', () => {
    for (const b of BLOCKS) { const p = { x: b.x, z: b.z }; settle(p); settle(p); assert.ok(BLOCKS.every((c) => Math.hypot(p.x - c.x, p.z - c.z) > c.r + BODY - 0.02), JSON.stringify(b)); }
  });
  it('heading is a real angle', () => {
    for (let a = -3.1; a < 3.14; a += 0.05) assert.ok(Math.abs(heading(Math.sin(a), Math.cos(a)) - a) < 0.001, String(a));
  });
});

describe('körebe: what a blindfold hides', () => {
  it('the blindfolded player is never told where anybody is, only sounds and what the hands feel', () => {
    let looked = 0;
    let far = 0;
    play(8, 'hard', (s) => {
      if (s.k % 5 !== 0 || (s.ph !== 'play' && s.ph !== 'intro' && s.ph !== 'guess')) return;
      const v = sim.view(s, s.ebe);
      looked += 1;
      v.men.forEach((m, i) => assert.equal(m === null, i !== s.ebe));
      assert.deepEqual(v.sweets, []);
      for (const e of v.ev) assert.ok(!['clap', 'touch', 'dash', 'giggle', 'sweet', 'caught'].includes(e[1]) || e[2] === s.ebe, e[1]);
      for (const h of v.heard) assert.equal(h.length, 5);
      for (const p of v.near) if (Math.hypot(p[0] - s.men[s.ebe]!.x, p[1] - s.men[s.ebe]!.z) > 1.6) far += 1;
      if (s.ph === 'guess') { assert.equal(v.grab!.seat, -1); assert.equal(v.grab!.options.length, 3); } else assert.equal(v.grab, null);
      v.score.forEach((n, i) => { if (i !== s.ebe) assert.equal(n, s.then[i]); });
    });
    assert.ok(looked > 200);
    assert.equal(far, 0);
  });
  it('the clues come one after the other and are true', () => {
    const s = ready();
    const i = runner(s);
    Object.assign(s.men[i]!, { x: 0, z: 3.3 });
    sim.step(s, all(s));
    const clue = () => sim.view(s, s.ebe).grab!;
    assert.deepEqual([clue().girl, clue().tall, clue().not], [null, null, -1]);
    for (let n = 0; n < TIME.clue3 + 2; n += 1) sim.step(s, all(s));
    assert.equal(clue().girl, s.men[i]!.girl);
    assert.equal(clue().tall, s.men[i]!.tall);
    assert.ok(clue().options.includes(clue().not) && clue().not !== i);
  });
  it('everybody else sees everything', () => {
    const s = ready();
    for (const v of [sim.view(s, runner(s)), sim.view(s, -1)]) { assert.ok(v.men.every((m) => m !== null)); assert.deepEqual(v.heard, []); }
    assert.equal(sim.view(s, -1).own, null);
    assert.equal(sim.view(s, 0).who.filter((w) => w & WHO.girl).length, 4);
  });
});
