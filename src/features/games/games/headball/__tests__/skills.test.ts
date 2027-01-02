import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HZ, type Input } from '../../../kit/arena/types.ts';
import { BALL, BAR, BTN, FULL, barOf, headballSim as sim, type HeadState } from '../engine/sim.ts';
import { CHOICE, COST, CUSHION, LASTS, LINE, SKILLS, activeOf, choiceOf, isPair, pairOf, type Pair, type Skill } from '../engine/skills.ts';

const NO: Input = [0];
const id = (n: Skill): number => SKILLS.indexOf(n);
/** A running match without the extras; the left player has these two and a full bar. */
function ready(a: Skill, b: Skill = 'super'): HeadState {
  const s = sim.create({ extras: 'off' }, 1);
  sim.step(s, [[choiceOf([id(a), id(b)])], NO]);
  while (s.hold > 0) sim.step(s, [NO, NO]);
  s.men[0].energy = FULL;
  return s;
}
const run = (s: HeadState, n: number, mine: Input = NO): void => { for (let i = 0; i < n; i += 1) sim.step(s, [mine, NO]); };
const press = (s: HeadState): void => { sim.step(s, [[BTN.power], NO]); sim.step(s, [NO, NO]); };

describe('head football: choosing skills', () => {
  it('two different ones travel in the input; the same twice or something unknown is refused', () => {
    for (let a = 0; a < SKILLS.length; a += 1) for (let b = 0; b < SKILLS.length; b += 1) {
      const v = choiceOf([a, b] as Pair);
      assert.deepEqual(pairOf(v + 37), [a, b]);
      assert.equal(sim.clean([v]) !== null, a !== b);
    }
    assert.equal(pairOf(37), null);
    assert.ok(!isPair(null));
  });
  it('chosen until the first whistle, never afterwards; an old app gets the super shot and the echo', () => {
    const s = ready('kite', 'hop');
    assert.deepEqual(s.men[0].sk, [id('kite'), id('hop')]);
    assert.deepEqual(s.men[1].sk, [0, 1]);
    sim.step(s, [[choiceOf([3, 4])], NO]);
    assert.deepEqual(s.men[0].sk, [id('kite'), id('hop')]);
  });
  it('the choice in the input presses no button', () => {
    const s = ready('rug');
    sim.step(s, [[choiceOf([1, 2])], NO]);
    assert.equal(s.men[0].kick, 0); assert.equal(s.men[0].energy, FULL); assert.ok(CHOICE > BTN.second);
  });
  it('costs energy, and without enough nothing happens', () => {
    const s = ready('hop');
    s.men[0].energy = COST - 2; press(s);
    assert.equal(s.men[0].on!.length, 0);
    s.men[0].energy = COST; press(s);
    assert.ok(activeOf(s.men[0], 'hop') && s.men[0].energy < 1); assert.deepEqual(s.uses, [1, 0]);
  });
  it('a goal clears what was going on', () => {
    const s = ready('spring'); press(s);
    s.ball = [4.2, 0.5, 12, 0]; s.men[1].x = 0;
    run(s, 20);
    assert.equal(s.score[0], 1); assert.equal(s.men[0].on!.length, 0);
  });
});

describe('head football: what each skill does', () => {
  it('echo: the last shot comes once more, a second and a half later', () => {
    const s = ready('echo');
    s.men[0].shot = [9, 5]; s.ball = [0, 5, 0, 0]; s.men[0].x = -4; s.men[1].x = 4;
    press(s);
    run(s, LASTS.echo - 4); assert.ok(Math.abs(s.ball[2]) < 1);
    run(s, 4); assert.ok(s.ball[2] > 5, `${s.ball[2]}`);
  });
  it('kite: a second press pulls the ball, otherwise the string does it at the end', () => {
    for (const wait of [30, LASTS.kite - 8]) {
      const s = ready('kite');
      s.men[0].x = -3; s.men[1].x = 4; s.ball = [2, 1, 0, 0];
      press(s); run(s, wait - 2); s.ball = [2, 2, 0, 0];
      if (wait < 60) press(s); else { s.men[0].on![0]![1] = 1; run(s, 2); }
      assert.ok(s.ball[2] < -5, `${wait}: ${s.ball[2]}`); assert.equal(activeOf(s.men[0], 'kite'), undefined);
    }
  });
  it('rug: the rival slides towards their goal and cannot jump for a moment', () => {
    const s = ready('rug');
    s.men[1].x = 0; s.ball = [0, 6, 0, 0];
    sim.step(s, [[BTN.power], NO]);
    for (let i = 0; i < 20; i += 1) sim.step(s, [NO, [BTN.jump | BTN.left]]);
    assert.ok(s.men[1].x > 0.8 && s.men[1].y === 0, `${s.men[1].x}`);
    for (let i = 0; i < HZ; i += 1) sim.step(s, [NO, [BTN.jump]]);
    assert.equal(activeOf(s.men[1], 'rug'), undefined);
  });
  it('cushion: a ball that falls on it stays where it is', () => {
    const s = ready('cushion');
    s.men[0].x = -2; s.men[1].x = 4; press(s);
    s.men[0].x = -4; s.ball = [-1.45, 3, 1, -4];
    run(s, 40);
    assert.ok(Math.abs(s.ball[0] + 1.45) < CUSHION.half && Math.abs(s.ball[2]) < 0.6, `${s.ball}`);
  });
  it('umbrella: a ball from above glides forward instead of falling on the head', () => {
    const s = ready('umbrella');
    s.men[0].x = -2; s.men[1].x = 4; press(s);
    s.ball = [-2, 3.2, 0, -3];
    run(s, 25);
    assert.ok(s.ball[2] > 2 && s.ball[1] > 1, `${s.ball}`);
  });
  it('line: the sheet before the own goal stops a high ball, not a low one and not my own shot', () => {
    for (const [y, v, held] of [[2.6, -10, true], [0.6, -10, false], [2.6, 10, false]] as const) {
      const s = ready('line');
      s.men[0].x = 1; s.men[1].x = 4; press(s);
      s.ball = [-LINE.x + (v < 0 ? 1 : -1), y, v, 2];
      run(s, 9);
      assert.equal(Math.abs(s.ball[2]) < 4, held, `${y} ${v}: ${s.ball}`);
    }
  });
  it('hop: two more jumps in the air, back after a landing', () => {
    const s = ready('hop');
    press(s); let top = 0;
    for (let i = 0; i < 100; i += 1) { sim.step(s, [[i % 14 < 3 ? BTN.jump : 0], NO]); top = Math.max(top, s.men[0].y); }
    const plain = ready('echo'); let low = 0;
    for (let i = 0; i < 100; i += 1) { sim.step(plain, [[i % 14 < 3 ? BTN.jump : 0], NO]); low = Math.max(low, plain.men[0].y); }
    assert.ok(top > low + 0.9, `${top} ${low}`);
  });
  it('spring: the own goal is lower and its bar throws the ball back', () => {
    const s = ready('spring'); press(s);
    assert.ok(Math.abs(barOf(s.men[0]) - (BAR - 0.35)) < 1e-9); assert.equal(barOf(s.men[1]), BAR);
    s.men[0].x = 0; s.men[1].x = 4; s.ball = [-4.1, barOf(s.men[0]) + 0.05, -8, 0];
    run(s, 6);
    assert.ok(s.ball[2] > 6, `${s.ball[2]}`); assert.ok(BALL > 0);
  });
  it('computers choose two and use them; the match stays finite', () => {
    const s = sim.create({}, 11); const m: [Record<string, number>, Record<string, number>] = [{}, {}];
    let a = 5; const rand = (): number => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; };
    for (let i = 0; i < 20_000 && s.won === null; i += 1) { const at = [sim.bot(s, 0, 'hard', m[0], rand), sim.bot(s, 1, 'hard', m[1], rand)] as const; for (const x of at) assert.ok(sim.clean([...x])); sim.step(s, at); for (const v of sim.points(s)) assert.ok(Number.isFinite(v)); }
    assert.ok(s.won !== null && s.uses[0] + s.uses[1] + s.supers[0] + s.supers[1] > 3);
  });
});
