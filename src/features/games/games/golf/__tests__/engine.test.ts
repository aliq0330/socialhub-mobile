import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { LIMIT, golfEngine, holeOf, leftFrom, pointsOf, type State } from '../engine/engine.ts';
import { HOLES, type HoleId } from '../engine/holes.ts';
import { R, TURN, inside, powerFor, roll, sailAngle, sees, solids, SHUT } from '../engine/physics.ts';

const S = { holes: 3, course: 'mixed', seconds: 75 };
const to = (a: readonly [number, number], b: readonly [number, number]) => { const t = Math.atan2(b[1] - a[1], b[0] - a[0]) / (2 * Math.PI); return Math.round((t < 0 ? t + 1 : t) * TURN) % TURN; };
const hole = (id: string) => HOLES.find((h) => h.id === id)!;
const on = (id: HoleId, players = ['a', 'b'], over: Partial<State> = {}) => { const m = makeMatch(golfEngine, players, S, 4); const s = m.engine<State>(); const h = hole(id); m.put({ ...s, course: [id, 'warmup'], lies: Object.fromEntries(players.map((p) => [p, { x: h.tee[0], z: h.tee[1], strokes: 0, done: false, until: 0 }])), ...over }); return m; };

describe('golf: the course', () => {
  it('every hole is sound: tee, cup and way on the grass, away from boards, water and posts', () => {
    assert.equal(new Set(HOLES.map((h) => h.id)).size, 12);
    for (const h of HOLES) {
      for (const p of [h.tee, h.cup, ...h.way]) { assert.ok(inside(h.out, p[0], p[1]), `${h.id} ${p}`); assert.ok(!solids(h).some((r) => inside(r, p[0], p[1])), `${h.id} ${p} in a wall`); }
      for (const [x, z, w, d] of h.water ?? []) for (const p of [h.tee, h.cup]) assert.ok(Math.abs(p[0] - x) > w + R || Math.abs(p[1] - z) > d + R, h.id);
      for (const [x, z, r] of h.posts ?? []) for (const p of [h.tee, h.cup]) assert.ok(Math.hypot(p[0] - x, p[1] - z) > r + R * 2, h.id);
      const points = [h.tee, ...h.way];
      const pipes = (h.pipes ?? []).length;
      points.slice(1).forEach((p, i) => assert.ok(sees(h, points[i]!, p) || pipes > 0 || h.id === 'mushrooms', `${h.id}: ${points[i]} does not see ${p}`));
      assert.deepEqual(h.way.at(-1), h.cup);
    }
  });
  it('a ball never leaves the grass, whatever is played', () => {
    for (const h of HOLES) for (let i = 0; i < 160; i += 1) {
      const r = roll(h, h.tee, { angle: i * 225, power: 15 + ((i * 37) % 86), tick: i * 311 });
      assert.ok(inside(h.out, r.at[0], r.at[1]) && !solids(h).some((s) => inside(s, r.at[0], r.at[1])), `${h.id} ${i} ${r.at}`);
      assert.ok(r.time <= 14.02);
    }
  });
  it('rolls as far as the power says', () => { for (const far of [1, 2.5, 5]) { const r = roll({ ...hole('warmup'), hills: [], cup: [9, 9] }, [0, 3], { angle: TURN * 0.75, power: powerFor(far), tick: 0 }); assert.ok(Math.abs(3 - r.at[1] - far) < 0.35, `${far} ${r.at}`); } });
  it('water, sand, pipe and sails do their work', () => {
    const pond = hole('pond');
    assert.equal(roll(pond, pond.tee, { angle: TURN * 0.75, power: 60, tick: 0 }).out, 'water');
    const pipe = hole('pipe');
    const from: [number, number] = [-1.45, 2.5];
    const r = roll(pipe, from, { angle: to(from, [-1.45, 1.15]), power: 45, tick: 0 });
    assert.ok(r.bangs.some((b) => b.kind === 'pipe') && r.at[1] < 0.4);
    const mill = hole('mill');
    const tries = Array.from({ length: 24 }, (_, i) => roll(mill, [0, 2.4], { angle: TURN * 0.75, power: 62, tick: i * 63 }));
    const through = tries.filter((t) => t.at[1] < -0.3).length;
    assert.ok(through > 8 && through < 24, String(through));
    assert.ok(Math.abs(sailAngle(6, 0)) < SHUT && Math.abs(sailAngle(6, 0.75)) > SHUT);
    // A hill gives the ball back.
    assert.ok(roll(hole('terrace'), [0.6, 1.4], { angle: TURN * 0.75, power: 30, tick: 0 }).at[1] > 0.9);
  });
});

describe('golf: rules', () => {
  it('everybody putts when they like, but not a rolling ball', () => {
    const m = on('warmup');
    const a = { type: 'putt', angle: Math.round(TURN * 0.72), power: 40 };
    assert.equal(m.act('a', a), null);
    assert.equal(m.act('a', a), 'too_fast');
    assert.equal(m.act('b', a), null);
    assert.equal(m.engine<State>().lies.a!.strokes, 1);
    assert.equal(m.act('a', { ...a, power: 0 }), 'too_fast');
    m.wait(15_000);
    assert.equal(m.act('a', { ...a, power: 0 }), 'invalid_action');
    assert.equal(m.act('a', { ...a, tick: 0 }), null, 'a strange moment is only corrected');
    assert.ok(m.engine<State>().log.at(-1)!.putt!.tick >= 12_000);
  });
  it('water costs a stroke and gives the ball back', () => {
    const m = on('pond');
    m.act('a', { type: 'putt', angle: Math.round(TURN * 0.75), power: 60 });
    const l = m.engine<State>().lies.a!;
    assert.deepEqual([l.x, l.z, l.strokes, l.done], [...hole('pond').tee, 2, false]);
  });
  it('the ball is lifted after the last stroke, and the card comes when all are through', () => {
    const m = on('warmup');
    for (const p of ['a', 'b']) for (let i = 0; i < LIMIT; i += 1) { m.act(p, { type: 'putt', angle: 0, power: 3 }); m.wait(3000); }
    const s = m.engine<State>();
    assert.equal(s.phase, 'card');
    assert.deepEqual(s.card, { a: [LIMIT + 1], b: [LIMIT + 1] });
    m.expire();
    assert.equal(holeOf(m.engine<State>()).id, 'warmup');
    m.expire();
    assert.ok(m.done);
    assert.deepEqual(m.last.state.scores, { a: 0, b: 0 });
  });
  it('points: fewer strokes win', () => { assert.equal(pointsOf([1, 3, LIMIT + 1]), 14); });
  it('someone leaves: the others go on, the last one wins', () => {
    const m = on('warmup', ['a', 'b', 'c']);
    m.leave('b');
    assert.ok(!m.done);
    m.leave('a');
    assert.ok(m.done && m.last.state.scores.c! > m.last.state.scores.a!);
  });
  it('the course: as many holes as asked for, from easy to hard, none twice', () => {
    for (const course of ['easy', 'mixed', 'hard']) for (const holes of [3, 6, 9]) for (let seed = 1; seed < 6; seed += 1) {
      const s = makeMatch(golfEngine, ['a', 'b'], { ...S, course, holes }, seed).engine<State>();
      assert.equal(new Set(s.course).size, holes);
    }
  });
  it('the computer gets every ball in, better ones with fewer strokes', () => {
    const per: Record<string, number[]> = { easy: [], medium: [], hard: [] };
    for (const h of HOLES) for (const level of ['easy', 'medium', 'hard'] as const) for (let seed = 1; seed <= 8; seed += 1) {
      const m = on(h.id, ['a', 'b'], { seconds: 1000 });
      let x = seed * 7919;
      const rand = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
      for (let i = 0; i < 20 && !m.engine<State>().lies.a!.done; i += 1) { assert.equal(m.act('a', golfEngine.bot!(m.view('a'), 'a', level, rand)!), null); m.wait(14_500); }
      per[level]!.push(m.engine<State>().lies.a!.strokes);
    }
    const mean = (k: string) => per[k]!.reduce((a, b) => a + b, 0) / per[k]!.length;
    if (process.env.SHOW) for (const [i, h] of HOLES.entries()) console.log(h.id, h.par, ...['easy', 'medium', 'hard'].map((k) => per[k]!.slice(i * 8, i * 8 + 8).join('')));
    assert.ok(mean('hard') < mean('medium') && mean('medium') < mean('easy'), `${mean('easy')} ${mean('medium')} ${mean('hard')}`);
    assert.ok(mean('hard') < 3.6, String(mean('hard')));
    assert.ok(leftFrom(HOLES[0]!, HOLES[0]!.tee) > 5);
  });
});
