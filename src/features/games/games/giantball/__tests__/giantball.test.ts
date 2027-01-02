import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PartyLine, PartyMatch, PARTY_DT } from '../../../kit/arena/party.ts';
import { readResult } from '../../../kit/arena/referee.ts';
import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { BTN, HZ, T, TIME, sizeOf } from '../engine/body.ts';
import { giantballEngine } from '../engine/engine.ts';
import { BALL_R, BARS, GOAL, ORBS, TOP, X, Z, aim, anchor, keep } from '../engine/field.ts';
import { CRANE, HOOKS, PLACE_IDS, craneIn } from '../engine/places.ts';
import { FLAG, POINTS, giantballSim as sim, goalOf, homeOf, teamsFor, type State } from '../engine/sim.ts';

const RULES = { minutes: 3, goals: 99, ball: 'normal', orbs: 'on' };
const REST: Input = [0, 0, 0, 0, 0];
const all = (s: State, mine: Input = REST, seat = 0): Input[] => s.men.map((_, i) => (i === seat ? mine : REST));
function play(seed: number, level: BotLevel, each?: (s: State) => void, settings: Record<string, string | number> = RULES): State {
  const s = sim.create(settings, 8, seed, 2);
  const rand = seeded(seed);
  const memory = s.men.map(() => ({}));
  for (let k = 0; k < HZ * 900 && !sim.over(s); k += 1) { sim.step(s, s.men.map((_, i) => sim.bot(s, i, level, memory[i]!, rand))); each?.(s); }
  return s;
}
/** The ball is free; everybody but seat 0 stands far away in the corners. */
function ready(settings: Record<string, string | number> = RULES): State {
  const s = sim.create(settings, 8, 1, 2);
  while (s.ph !== 'play') sim.step(s, all(s));
  s.men.forEach((p, i) => { if (i > 0) Object.assign(p, { x: (i % 2 ? 1 : -1) * 28, z: -20 + i * 3, y: 0 }); });
  s.cars = [];
  return s;
}
const run = (s: State, steps: number, mine: Input = REST, each?: () => void): void => { for (let i = 0; i < steps; i += 1) { sim.step(s, all(s, mine)); each?.(); } };

describe('giant ball: the street', () => {
  it('keeps everything inside, from every side and at the highest speeds', () => {
    const rand = seeded(4);
    for (const r of [0.55, BALL_R]) for (let n = 0; n < 3000; n += 1) {
      const o = { x: (rand() - 0.5) * 2 * (X - r), y: r + rand() * (TOP - 2 * r), z: (rand() - 0.5) * 2 * (Z - r) };
      keep(o, r, () => undefined);
      const [vx, vy, vz] = [(rand() - 0.5) * 4, (rand() - 0.5) * 4, (rand() - 0.5) * 4];
      for (let k = 0; k < 60; k += 1) {
        o.x += vx; o.y += vy; o.z += vz;
        keep(o, r, () => undefined);
        assert.ok(Math.abs(o.x) <= X - r + 1e-6 && o.y >= r - 1e-6 && o.y <= TOP && Math.abs(o.z) <= Z + GOAL.deep - r + 1e-6, `${r} ${JSON.stringify(o)}`);
        if (Math.abs(o.z) > Z + 1) assert.ok(Math.abs(o.x) <= GOAL.half && o.y <= GOAL.high);
      }
    }
  });
  it('a line meets the houses, the bridges and the back of the goal, never the sky', () => {
    assert.equal(aim({ x: 0, y: 2, z: 0 }, 1, 0, 0, 90)!.x, X);
    assert.equal(aim({ x: 20, y: 2, z: 0 }, 0, 1, 0, 90), null);
    assert.equal(aim({ x: 20, y: 2, z: 0 }, 0, -1, 0, 90), null);
    assert.equal(aim({ x: 0, y: 5, z: 60 }, 0, 0, 1, 90)!.z, Z + GOAL.deep);
    assert.equal(aim({ x: 15, y: 5, z: 60 }, 0, 0, 1, 90)!.z, Z);
    const bar = aim({ x: 0, y: 2, z: 30 }, 0, 1, 0, 90)!;
    assert.equal(bar.y, BARS[1]!.y0);
  });
  it('there is a place for the hook wherever somebody stands and wherever they want to go', () => {
    for (let x = -28; x <= 28; x += 8) for (let z = -58; z <= 58; z += 8) for (let a = 0; a < 6.3; a += 0.5) {
      const h = anchor({ x, y: 1.5, z }, Math.sin(a), Math.cos(a));
      assert.ok(h && h.y > 6 && h.y < TOP, `${x} ${z} ${a}`);
    }
  });
});

describe('giant ball: the rules', () => {
  it('a whole match of computers ends in time, everybody stays in the street, and it plays the same again', () => {
    const one = play(5, 'medium', (s) => {
      for (const p of s.men) assert.ok(Math.abs(p.x) <= X && p.y >= 0 && p.y <= TOP && Math.abs(p.z) <= Z + GOAL.deep && p.r >= -3.15 && p.r <= 3.15);
      assert.ok(Math.abs(s.ball.x) <= X - BALL_R + 0.01 && s.ball.y >= BALL_R - 0.01);
    });
    assert.ok(sim.over(one));
    assert.ok(one.k < (3 * 60 + 480) * HZ);
    assert.deepEqual(play(5, 'medium'), one);
    const r = sim.result(one);
    assert.ok(readResult({ over: true, how: 'played', ...r }, 8, 99_999));
    assert.equal(r.stats.goals!.reduce((a, b) => a + b, 0) <= one.score[0] + one.score[1], true);
  });
  it('goals fall at every level, for both sides, and somebody scored most of them', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const sum = [0, 0];
      let named = 0;
      for (let seed = 1; seed <= 4; seed += 1) { const s = play(seed, level); sum[0]! += s.score[0]; sum[1]! += s.score[1]; named += s.men.reduce((n, p) => n + p.goals, 0); }
      assert.ok(sum[0]! > 0 && sum[1]! > 0 && sum[0]! + sum[1]! >= 6, `${level} ${sum.join(':')}`);
      assert.ok(named > (sum[0]! + sum[1]!) * 0.8);
    }
  });
  it('four against four; friends may play together against the computer', () => {
    for (let people = 1; people <= 8; people += 1) for (const sides of ['split', 'together']) {
      const t = teamsFor({ sides }, people);
      assert.equal(t.filter((x) => x === 0).length, 4);
      if (sides === 'together' && people <= 4) assert.ok(t.slice(0, people).every((x) => x === 0));
      else assert.deepEqual(t.slice(0, 2), [0, 1]);
    }
  });
  it('a charge from behind sends the ball towards the goal one looks at, a burning one further', () => {
    const far = [0, 9999].map((pow) => {
      const s = ready();
      Object.assign(s.ball, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 });
      Object.assign(s.men[0]!, { x: 0, y: 0, z: -10, pow });
      run(s, 1, [0, 0, 0, 0, BTN.kick]);
      run(s, 20);
      assert.ok(s.ball.vz > 18, `${s.ball.vz}`);
      assert.ok(s.ev.some((e) => e[1] === 'shot' && e[2] === 0));
      assert.equal(s.ball.hot > 0, pow > 0);
      run(s, 20);
      return s.ball.z;
    });
    assert.ok(far[1]! > far[0]! + 6);
  });
  it('a ball that is pulled comes, and two of a side pull it much faster than one', () => {
    const way = [1, 2].map((n) => {
      const s = ready();
      Object.assign(s.ball, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 });
      Object.assign(s.men[0]!, { x: -4, y: 0, z: 36 });
      Object.assign(s.men[2]!, { x: 4, y: 0, z: 36 });
      for (let i = 0; i < 45; i += 1) sim.step(s, s.men.map((_, k) => (k === 0 || (n === 2 && k === 2) ? [0, 0, 0, 0, BTN.pull] : REST)));
      return s.ball.z;
    });
    assert.ok(way[0]! > 6, `${way}`);
    assert.ok(way[1]! > way[0]! * 1.5, `${way}`);
  });
  it('the hook carries: held, it swings along the street above the ground; let go, one flies on', () => {
    const s = ready();
    Object.assign(s.ball, { x: -20, z: -60 });
    const p = s.men[0]!;
    Object.assign(p, { x: 10, y: 0, z: -40 });
    let high = 0;
    run(s, 40, [0, 100, 0, 0, BTN.swing], () => { high = Math.max(high, p.y); });
    assert.ok(high > 3 && p.z > -26, `${high} ${p.z}`);
    const v = p.vz;
    run(s, 1, [0, 100, 0, 0, 0]);
    assert.ok(p.rope === 0 && p.vz >= v * 0.95 && p.vy > 0);
  });
  it('a fast ball runs people over; they are up again and safe for a moment, and nobody is ever out', () => {
    const s = ready();
    const p = s.men[1]!;
    Object.assign(p, { x: 0, y: 0, z: 20 });
    Object.assign(s.ball, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 26 });
    run(s, 20);
    assert.ok(p.down > 0 && s.ev.some((e) => e[1] === 'flat' && e[2] === 1));
    run(s, TIME.down + 1);
    assert.ok(p.down === 0 && p.safe > 0);
  });
  it('charging into a rival knocks them over, a friend not', () => {
    for (const [other, falls] of [[1, true], [2, false]] as const) {
      const s = ready();
      Object.assign(s.ball, { x: -20, z: -60 });
      Object.assign(s.men[0]!, { x: 0, y: 0, z: 0 });
      Object.assign(s.men[other]!, { x: 0, y: 0, z: 5 });
      run(s, 1, [0, 0, 0, 0, BTN.kick]);
      run(s, 8);
      assert.equal(s.men[other]!.down > 0, falls);
      assert.equal(s.men[0]!.tackles, falls ? 1 : 0);
    }
  });
  it('a goal counts for the side that shoots there, names who shot and who helped, and everything starts again', () => {
    const s = ready();
    s.touch = [[2, s.k], [0, s.k]];
    Object.assign(s.ball, { x: 0, y: BALL_R, z: 68, vx: 0, vy: 0, vz: 30 });
    run(s, 10);
    assert.deepEqual(s.score, [1, 0]);
    assert.equal(s.ph, 'goal');
    assert.deepEqual([s.men[0]!.goals, s.men[2]!.assists], [1, 1]);
    assert.ok(s.men[0]!.points >= POINTS.goal && s.men[2]!.points >= POINTS.assist);
    run(s, TIME.goal);
    assert.ok(s.ph === 'count' && s.ball.z === 0 && s.men[0]!.z * homeOf(0) > 0);
    assert.ok(goalOf(0) > 0 && goalOf(1) < 0);
  });
  it('touching a burning sphere gives a burning shot, and it is gone for a while; without them there are none', () => {
    const s = ready();
    const [x, y, z] = ORBS[0]!;
    Object.assign(s.ball, { x: 20, z: 60 });
    Object.assign(s.men[0]!, { x, y: y - 1, z, vy: 0 });
    run(s, 1);
    assert.ok(s.men[0]!.pow > 0 && s.orbs[0]! > 0 && sim.view(s, 1).orbs[0] === 0);
    assert.deepEqual(sim.view(ready({ ...RULES, orbs: 'off' }), 0).orbs, [0, 0, 0, 0]);
  });
  it('a draw goes on until the next goal, with a ball that gets hotter, and not for ever', () => {
    const s = ready();
    Object.assign(s.ball, { x: 0, z: 0, y: BALL_R });
    s.left = 1;
    run(s, 2);
    assert.ok(s.ph === 'play' && s.left === 0 && s.ev.some((e) => e[1] === 'golden'));
    const t = JSON.parse(JSON.stringify(s)) as State;
    Object.assign(s.ball, { z: 70, vz: 30 });
    run(s, TIME.goal + TIME.end + 10);
    assert.ok(sim.over(s));
    assert.equal(sim.result(s).won !== -1, true);
    run(t, TIME.golden + TIME.end + 5);
    assert.ok(sim.over(t) && sim.result(t).won === -1 && sim.result(t).side?.length === 0);
  });
  it('so many goals end the match early', () => {
    const s = ready({ ...RULES, goals: 1 });
    Object.assign(s.ball, { x: 0, y: BALL_R, z: -70, vz: -30 });
    run(s, TIME.goal + TIME.end + 10);
    assert.ok(sim.over(s));
    assert.deepEqual(sim.result(s).side, [1, 3, 5, 7]);
  });
  it('refuses what no phone sends', () => {
    for (const bad of [null, [], [0, 0, 0, 0], [101, 0, 0, 0, 0], [0, 0, 0, 0, 64], [0, 0, 0, 0, -1], [0.5, 0, 0, 0, 0], [0, 0, 9999, 0, 0], ['1', 0, 0, 0, 0]]) assert.equal(sim.clean(bad), null);
    assert.deepEqual(sim.clean([1, -2, 300, -20, 15]), [1, -2, 300, -20, 15]);
  });
});

describe('giant ball: on the line', () => {
  it('a phone that is a quarter of a second behind sees its own body and the ball where the server has them', () => {
    let to: { at: number; m: string }[] = [];
    let now = 0;
    const rand = seeded(9);
    const match = new PartyMatch(sim, RULES, ['a', 'b'], 1, 0, rand);
    match.join('a', '', (m) => to.push({ at: now + 120, m }), 0);
    match.join('b', '', () => undefined, 0);
    let line: PartyLine<State, ReturnType<typeof sim.view>> | null = null;
    const out: { at: number; from: number; list: Input[] }[] = [];
    let worst = 0;
    let jumps = 0;
    let steps = 0;
    let before: number[] | null = null;
    for (let f = 0; f < 60 * 45; f += 1) {
      now += 1000 / 60;
      match.tick(now);
      if (match.phase === 'over') break;
      for (const o of out.filter((x) => x.at <= now)) { match.input(0, o.from, o.list); out.splice(out.indexOf(o), 1); }
      for (const x of to.filter((q) => q.at <= now)) {
        const m = JSON.parse(x.m) as { t: string; a: number; s: ReturnType<typeof sim.view> };
        if (m.t !== 's') continue;
        if (!line) line = new PartyLine(sim, m.s, 0); else line.correct(m.s, m.a);
      }
      to = to.filter((q) => q.at > now);
      if (!line) continue;
      const t = f / 60;
      line.advance(PARTY_DT / 2, [Math.round(Math.sin(t) * 80), 60, Math.round(Math.sin(t * 0.4) * 200), 10, t % 4 < 1.4 ? BTN.swing : t % 4 < 2.4 ? BTN.pull : t % 1.5 < 0.2 ? BTN.kick : t % 1 < 0.1 ? BTN.jump : 0]);
      if (line.unsent >= 2) { const s = line.send(); out.push({ at: now + 120, from: s.from, list: s.list }); }
      const shown = line.shown();
      const ball = shown.things[0]!;
      if (before && line.sure.ph === 'play') { steps += 1; const d = Math.hypot(ball[0]! - before[0]!, ball[1]! - before[1]!, ball[2]! - before[2]!); worst = Math.max(worst, d); if (d > 1.4) jumps += 1; }
      before = line.sure.ph === 'play' ? ball : null;
      assert.ok(shown.at[0]!.length === 4 && shown.at.every((p) => p!.every((v) => Number.isFinite(v))));
    }
    assert.ok(steps > 1000, `${steps}`);
    assert.ok(jumps < steps * 0.01, `${jumps} jumps, the largest ${worst.toFixed(2)} m`);
  });
  it('a view is small, and tells of a rope and a fall by flags', () => {
    const s = play(3, 'hard', (x) => { if (x.k % 50 === 0) assert.ok(JSON.stringify(sim.view(x, 0), (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e3) / 1e3 : v)).length < 2300); });
    assert.equal(sim.view(s, -1).own, null);
    assert.ok(FLAG.safe === 128 && T(1) === 30);
  });
  it('the platform books it', () => {
    assert.equal(giantballEngine.id, 'giantball');
    const start = giantballEngine.init(['a', 'b'], { minutes: 4 }, { now: 0 } as never);
    assert.equal(start.deadline, (4 * 60 + 480 + 150) * 1000);
  });
  it('names the side that won together, and in a draw nobody', () => {
    const start = giantballEngine.init(['a', 'b', 'c'], { minutes: 4 }, { now: 0 } as never);
    const book = (score: number[], side: number[], won: number, gone: string[] = []) => giantballEngine.act({ ...start.state, gone }, 'a', { type: 'report' }, { now: 1, report: { over: true, score, won, how: 'played', stats: {}, side } } as never);
    const win = book([40, 90, 10, 0, 0, 0, 0, 0], [0, 2, 4, 6], 0);
    assert.deepEqual(win.winners, ['a', 'c']);
    assert.deepEqual(win.scores, { a: 40, b: 90, c: 10 });
    const draw = book([40, 90, 10, 0, 0, 0, 0, 0], [], -1, ['c']);
    assert.equal(draw.winners, undefined);
    assert.deepEqual(draw.scores, { a: 90, b: 90, c: 0 });
  });
});

describe('giant ball: four places and three hooks', () => {
  const at = (map: string): State => ready({ ...RULES, map });
  it('a room names its place, a surprise is the same on every phone, an old room stays in the street', () => {
    assert.deepEqual(PLACE_IDS.map((map) => at(map).map), [0, 1, 2, 3]);
    assert.equal(ready().map, 0);
    const drawn = new Set(Array.from({ length: 40 }, (_, i) => sim.create({ ...RULES, map: 'surprise', match: `m${i}` }, 8, 1, 2).map));
    assert.equal(drawn.size, 4);
  });
  it('the ball grows in the snow, moves heavier, loses snow at a shot, and never gets stuck in the goal', () => {
    const s = at('winter');
    Object.assign(s.ball, { x: 0, y: BALL_R, z: -40, vx: 0, vy: 0, vz: 30 });
    Object.assign(s.men[0]!, { x: 24, z: 60 });
    run(s, 60);
    assert.ok(s.ball.big > 0.25 && sizeOf(s.ball) > BALL_R + 0.3, String(s.ball.big));
    const was = s.ball.big;
    Object.assign(s.ball, { x: 0, y: sizeOf(s.ball), z: 0, vx: 0, vy: 0, vz: 0 });
    Object.assign(s.men[0]!, { x: 0, y: 0, z: -9, vx: 0, vy: 0, vz: 0, r: 0, cd: 0, rope: 0 });
    run(s, 12, [0, 100, 0, 0, BTN.kick]);
    assert.ok(s.ball.big < was * 0.7 && s.ball.vz > 5);
    assert.equal(at('street').ball.big, 0);
    Object.assign(s.ball, { x: 0, y: 7, z: 60, vx: 0, vy: 0, vz: 30, big: 1 });
    run(s, 40);
    assert.equal(s.score[0] + s.score[1], 1);
  });
  it('the crane takes the ball to the middle and lets it go; a shot frees it', () => {
    const s = at('harbor');
    while (craneIn(s.k + 1) !== 0) { sim.step(s, all(s)); Object.assign(s.ball, { x: -12, y: BALL_R, z: 40, vx: 0, vy: 0, vz: 0 }); }
    sim.step(s, all(s));
    assert.ok(s.ball.held > 0);
    run(s, CRANE.lasts);
    assert.ok(s.ball.held === 0 && Math.abs(s.ball.z) < 4 && s.ball.y > 12, JSON.stringify(s.ball));
    s.ball.held = 50; Object.assign(s.ball, { x: 0, y: BALL_R, z: 0 });
    Object.assign(s.men[0]!, { x: 0, y: 0, z: -7, vx: 0, vy: 0, vz: 0, r: 0, cd: 0 });
    run(s, 10, [0, 100, 0, 0, BTN.kick]);
    assert.ok(s.ball.held === 0 && s.ball.vz > 5);
  });
  it('on the moon one jumps higher and the ball hangs longer', () => {
    const top = (map: string): number => { const s = at(map); Object.assign(s.men[0]!, { x: 20, z: 20 }); let h = 0; run(s, 50, [0, 0, 0, 0, BTN.jump], () => { h = Math.max(h, s.men[0]!.y); }); return h; };
    assert.ok(top('moon') > top('street') * 1.7);
    const fall = (map: string): number => { const s = at(map); Object.assign(s.ball, { x: 0, y: 20, z: 0, vx: 0, vy: 0, vz: 0 }); let n = 0; while (s.ball.y > BALL_R + 0.1 && n < 200) { sim.step(s, all(s)); n += 1; } return n; };
    assert.ok(fall('moon') > fall('street') * 1.4);
  });
  it('the hook one picks is taken before the kick-off and not in the match; each is better at something', () => {
    const s = sim.create(RULES, 8, 1, 2);
    sim.step(s, all(s, [0, 0, 0, 0, 1 << 4]));
    assert.equal(s.men[0]!.hk, 1);
    while (s.ph !== 'play') sim.step(s, all(s, [0, 0, 0, 0, 2 << 4]));
    run(s, 3, [0, 0, 0, 0, 1 << 4]);
    assert.equal(s.men[0]!.hk, 2);
    for (const k of ['swing', 'force', 'reel'] as const) assert.ok(new Set(HOOKS.map((h) => h[k])).size > 1, k);
    assert.ok(HOOKS[0]!.swing > HOOKS[1]!.swing && HOOKS[1]!.reel > HOOKS[0]!.reel && HOOKS[2]!.force > HOOKS[1]!.force);
  });
  it('three who pull together are the giant pull, told once', () => {
    const pull = (n: number): { v: number; told: number } => {
      const s = at('street');
      Object.assign(s.ball, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 });
      const own = s.men.flatMap((p, i) => (p.team === 0 ? [i] : [])).slice(0, n);
      own.forEach((i, j) => Object.assign(s.men[i]!, { x: -3 + j * 3, y: 0, z: 24, vx: 0, vy: 0, vz: 0 }));
      let told = 0;
      for (let k = 0; k < 24; k += 1) { sim.step(s, s.men.map((_, i) => (own.includes(i) ? [0, 0, 0, 0, BTN.pull] as Input : REST))); told += s.ev.filter((e) => e[0] === s.k && e[1] === 'giant').length; }
      return { v: s.ball.vz, told };
    };
    const [two, three] = [pull(2), pull(3)];
    assert.ok(three.v > two.v * 1.15, `${two.v} ${three.v}`);
    assert.deepEqual([two.told, three.told], [0, 1]);
  });
  it('whole matches of computers end everywhere, with goals', () => {
    for (const map of PLACE_IDS) { const s = play(5, 'medium', (x) => { assert.ok(Math.abs(x.ball.x) <= X && x.ball.y > 0); }, { ...RULES, map }); assert.ok(sim.over(s) && s.score[0] + s.score[1] > 0, `${map} ${s.score.join()}`); }
  });
});
