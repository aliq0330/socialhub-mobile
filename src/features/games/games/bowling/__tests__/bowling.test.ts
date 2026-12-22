import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { BotLevel } from '../../../referee/types.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { POCKET, bowlingEngine, isSplit, plan, type View } from '../engine/engine.ts';
import { ALL, LANE, count, launch, roll, stands, step } from '../engine/physics.ts';
import { complete, mark, points, rowOf, totals } from '../engine/score.ts';

const straight = { x: 0, aim: 0, power: 600, spin: 0 };

describe('bowling: the ball and the pins', () => {
  it('rolls the same way every time', () => assert.deepEqual(roll({ x: 120, aim: -310, power: 640, spin: 410 }, ALL, 'house', false), roll({ x: 120, aim: -310, power: 640, spin: 410 }, ALL, 'house', false)));
  it('leaves untouched pins standing and still', () => {
    const r = launch({ x: 1000, aim: 1000, power: 600, spin: 0 }, ALL, 'house', false);
    while (step(r));
    assert.equal(r.ball.gutter, 1);
    assert.ok(r.pins.every((p) => stands(p) && !p.hit));
  });
  it('knocks many pins down through the middle, none of them through the floor', () => {
    const r = launch(straight, ALL, 'house', false);
    while (step(r)) for (const p of r.pins) assert.ok(p.y > LANE.sink - 0.1 && p.y < 2.5 && Math.abs(p.x) < 1, `${r.t.toFixed(2)}: ${p.x} ${p.y}`);
    assert.ok(r.pins.filter(stands).length <= 4);
  });
  it('strikes with a hook into the pocket, on both oils', () => { for (const oil of ['house', 'sport'] as const) assert.equal(roll(POCKET[oil], ALL, oil, false).left, 0, oil); });
  it('spin bends the ball to its side, more on the dry boards', () => {
    const at = (spin: number) => { const r = launch({ ...straight, spin }, 0, 'house', false); let half = 0; while (r.ball.z > LANE.head) { step(r); if (half === 0 && r.ball.z < LANE.head / 2) half = r.ball.x; } return [half, r.ball.x] as const; };
    const [h, e] = at(500);
    assert.ok(e > 0.2 && h > 0 && h < e / 2, `${h} ${e}`);
    assert.ok(Math.abs(at(-500)[1] + e) < 1e-9);
    assert.equal(at(0)[1], 0);
  });
  it('keeps the ball out of the gutter with rails', () => {
    const w = { x: 900, aim: 900, power: 500, spin: 0 };
    assert.ok(roll(w, ALL, 'house', false).gutter);
    assert.ok(!roll(w, ALL, 'house', true).gutter);
  });
  it('is quick enough for the referee', () => { const t = performance.now(); for (let i = 0; i < 10; i += 1) roll({ ...straight, aim: i * 10 }, ALL, 'house', false); assert.ok(performance.now() - t < 1500); });
});

describe('bowling: the sheet', () => {
  const x = [10];
  it('counts a perfect game', () => { assert.equal(points([...Array.from({ length: 9 }, () => x), [10, 10, 10]]), 300); assert.equal(points([x, x, x, x, [10, 10, 10]]), 150); });
  it('counts spares, strikes and open frames', () => {
    const f = [[7, 3], [4, 2], [10], [3, 6], [9, 1, 5]];
    assert.deepEqual(totals(f), [14, 20, 39, 48, 63]);
    assert.equal(points(f), 63);
  });
  it('waits for the bonus balls', () => assert.deepEqual(totals([[10], [4], [], [], []]), [null, null, null, null, null]));
  it('knows when a frame is over', () => {
    assert.ok(complete([10], false) && !complete([10], true) && !complete([4], false) && complete([4, 5], true) && !complete([4, 6], true) && complete([4, 6, 3], true));
  });
  it('writes the marks', () => {
    const w = (f: number[], last = false) => f.map((_, i) => mark(f, i, last)).join('');
    assert.deepEqual([w([10]), w([7, 3]), w([0, 10]), w([0, 0]), w([10, 10, 10], true), w([10, 4, 6], true), w([4, 6, 10], true), w([10, 0, 10], true)], ['X', '7/', '-/', '--', 'XXX', 'X4/', '4/X', 'X-/']);
  });
  it('counts strikes in a row', () => { assert.equal(rowOf([[10], [10], [], [], []]), 2); assert.equal(rowOf([[10], [3, 4], [10], [], []]), 1); assert.equal(rowOf([[10], [10], [10, 10, 4]]), 0); });
  it('sees a split', () => { assert.ok(isSplit((1 << 6) | (1 << 9))); assert.ok(!isSplit((1 << 2) | (1 << 5))); assert.ok(!isSplit(ALL)); assert.ok(!isSplit(1 << 9)); });
});

describe('bowling: the match', () => {
  const act = (m: ReturnType<typeof makeMatch>, p: string, frame: number, ball: number, w: object = POCKET.house) => m.act(p, { type: 'roll', frame, ball, ...w });
  it('everybody bowls the same frame, and the next begins when all are done', () => {
    const m = makeMatch(bowlingEngine, ['a', 'b'], { frames: 3 });
    m.wait(4000);
    assert.equal(act(m, 'a', 0, 0), null);
    assert.equal(m.view<View>('b').sheet.a![0]![0], 10);
    assert.equal(act(m, 'a', 0, 0), 'duplicate');
    assert.equal(act(m, 'b', 0, 0, { x: 1000, aim: 1000, power: 500, spin: 0 }), null);
    assert.equal(act(m, 'b', 0, 1), 'too_fast');
    assert.equal(act(m, 'b', 0, 1, { x: 1.5, aim: 0, power: 1, spin: 0 }), 'invalid_action');
    m.wait(9000);
    assert.equal(act(m, 'b', 0, 1), null);
    assert.equal(m.last.phase, 'card');
    assert.deepEqual(m.view<View>(null).sheet.b![0], [0, 10]);
    m.expire();
    assert.equal(m.view<View>(null).index, 1);
  });
  it('believes nobody who claims their own pins', () => {
    const m = makeMatch(bowlingEngine, ['a', 'b'], {});
    m.wait(4000);
    act(m, 'a', 0, 0, { x: 1000, aim: 1000, power: 500, spin: 0, down: 10, left: 0 });
    assert.equal(m.view<View>(null).sheet.a![0]![0], 0);
  });
  it('closes a frame when the time is up, and an empty hall after two', () => {
    const m = makeMatch(bowlingEngine, ['a', 'b'], { frames: 10 });
    m.expire(); m.expire(); m.expire();
    assert.ok(m.done);
  });
  it('lets the last one there win', () => {
    const m = makeMatch(bowlingEngine, ['a', 'b'], {});
    m.wait(4000);
    act(m, 'a', 0, 0);
    m.leave('a');
    assert.ok(m.done && m.last.state.scores.b! > m.last.state.scores.a!);
  });
  it('aims at what is left', () => {
    for (const id of [6, 9, 0, 3]) assert.equal(count(roll(plan(1 << id, 'house'), 1 << id, 'house', false).left), 0, String(id + 1));
  });
  it('computers play whole matches; the better ones score more', () => {
    const sum: Record<string, number> = { easy: 0, medium: 0, hard: 0 };
    for (let seed = 1; seed <= 6; seed += 1) {
      const levels: BotLevel[] = ['easy', 'medium', 'hard'];
      // The computers of this test have no clock: every ball waits for the lane.
      const patient = { ...bowlingEngine, act: ((s, p, a, ctx) => bowlingEngine.act({ ...(s as View), begun: 0, busy: Object.fromEntries((s as View).players.map((q) => [q, 0])), until: ctx.now + 60_000 }, p, a, ctx)) as typeof bowlingEngine.act };
      const m = makeMatch(patient, levels, { frames: 5, oil: seed % 2 ? 'house' : 'sport' }, seed);
      playOut(patient, m, levels, levels);
      for (const l of levels) sum[l]! += m.last.state.scores[l]! / 6;
    }
    assert.ok(sum.hard! > sum.medium! && sum.medium! > sum.easy!, JSON.stringify(sum));
    assert.ok(sum.easy! > 15 && sum.hard! < 140, JSON.stringify(sum));
    console.log('average of five frames', JSON.stringify(sum));
  });
});
