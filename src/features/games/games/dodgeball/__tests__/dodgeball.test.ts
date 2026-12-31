import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { PartyLine, PartySolo } from '../../../kit/arena/party.ts';
import type { ArenaSettings, BotLevel, Input } from '../../../kit/arena/types.ts';
import { ATTACK, BOARDS, COURT, LINE, half } from '../engine/court.ts';
import { BTN, REACH, TIME, WINDOW, dodgeballSim as G, standing, target, type State } from '../engine/sim.ts';

const seeded = (seed: number) => { let r = seed; return () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; }; };
const REST: Input = [0, 0, 0, 0, 0];
const start = (settings: ArenaSettings = {}, seed = 3): State => { const s = G.create(settings, G.seats(settings, 1), seed); while (s.ph !== 'play') G.step(s, s.men.map(() => REST)); return s; };
const idle = (s: State, steps = 1, mine: Input = REST, seat = 0): void => { for (let i = 0; i < steps; i += 1) G.step(s, s.men.map((_, n) => (n === seat ? mine : REST))); };
/** A ball thrown by seat 1 (red) flies straight at seat 0 from so many metres away. */
function incoming(s: State, metres: number, speed = 14): void {
  const p = s.men[0]!;
  Object.assign(p, { x: 0, z: 5 });
  s.men.forEach((q, i) => { if (i > 1) q.x = i % 4 < 2 ? 4.8 : -4.8; });
  Object.assign(s.men[1]!, { x: 0, z: -5 });
  const t = metres / speed;
  Object.assign(s.balls[0]!, { s: 2, by: 1, x: 0, z: 5 - metres, vx: 0, vz: speed, y: 1.4, vy: (0.88 - 1.4) / t + 4.905 * t, p: 0.6, c: 0, n: 1, missed: 0 });
}
const said = (s: State, kind: string): boolean => s.ev.some((e) => e[1] === kind);

test('seats: two teams of the chosen size, and never fewer seats than people', () => {
  assert.equal(G.seats({}, 1), 8);
  assert.equal(G.seats({ size: 2 }, 2), 4);
  assert.equal(G.seats({ size: 2 }, 5), 6);
  assert.equal(G.seats({ size: 3 }, 8), 8);
  const count = (s: State) => [0, 1].map((t) => s.men.filter((p) => p.team === t).length);
  assert.deepEqual(count(G.create({}, 8, 1)), [4, 4]);
  const friends = G.create({ sides: 'together', size: 3 }, 6, 1);
  assert.deepEqual(friends.men.map((p) => p.team), [0, 0, 0, 1, 1, 1]);
});

test('a ball that hits puts the player out, the thrower gets the points', () => {
  const s = start();
  incoming(s, 5);
  idle(s, 20);
  assert.ok(said(s, 'hit'));
  assert.equal(standing(s.men[0]!), false);
  assert.equal(s.men[1]!.hits, 1);
  idle(s, TIME.down + 90);
  assert.equal(s.men[0]!.m, 5, 'gets up and watches from the side');
  assert.ok(Math.abs(s.men[0]!.x) > BOARDS.x);
});

test('catching in time: I stay, the ball is mine, the thrower is out', () => {
  const s = start();
  incoming(s, 5);
  idle(s, 7);
  idle(s, 14, [0, 0, BTN.main, 0, 0]);
  assert.ok(said(s, 'catch') || said(s, 'perfect'));
  assert.ok(standing(s.men[0]!));
  assert.equal(s.men[0]!.h, 0);
  assert.equal(standing(s.men[1]!), false);
  assert.equal(s.men[0]!.catches, 1);
});

test('catching too early or with a ball in the hands does not help', () => {
  const early = start();
  incoming(early, 9, 12);
  idle(early, 2, [0, 0, BTN.main, 0, 0]);
  idle(early, 28);
  assert.equal(standing(early.men[0]!), false);
  const full = start();
  Object.assign(full.men[0]!, { h: 1 });
  Object.assign(full.balls[1]!, { s: 1, by: 0, c: 0 });
  incoming(full, 5);
  idle(full, 7);
  idle(full, 14, [0, 0, BTN.main, 0, 0]);
  assert.equal(standing(full.men[0]!), false);
});

test('a jump clears the ball, a slide goes under it, a step to the side lets it by', () => {
  for (const [name, wait, input] of [['jump', 4, [0, 0, BTN.jump, 0, 0]], ['slide', 4, [100, 0, BTN.slide, 0, 0]], ['run', 0, [100, 0, 0, 0, 0]]] as const) {
    const s = start();
    incoming(s, 5);
    idle(s, wait);
    idle(s, 18, input);
    assert.ok(standing(s.men[0]!), name);
    assert.ok(!said(s, 'hit'), name);
  }
  // the slide itself: low enough even without leaving the way of the ball
  const s = start();
  incoming(s, 5);
  Object.assign(s.men[0]!, { m: 3, sl: 30, vx: 0, vz: 0 });
  idle(s, 14);
  assert.ok(standing(s.men[0]!), 'under it');
});

test('charging and letting go: the longer the harder, and the throw goes where it is aimed', () => {
  const speed = (steps: number): number => {
    const s = start();
    Object.assign(s.men[0]!, { x: 0, z: 5, h: 0 });
    Object.assign(s.balls[0]!, { s: 1, by: 0, c: 0 });
    idle(s, 1);
    idle(s, steps, [0, 0, BTN.main, 0, 0]);
    idle(s, TIME.wind + 2, [0, 0, 0, 60, -80]);
    const b = s.balls[0]!;
    assert.equal(b.s, 2);
    assert.ok(Math.abs(b.vx / b.vz + 0.75) < 0.35, `goes to the right and forward: ${b.vx} ${b.vz}`);
    return Math.sqrt(b.vx * b.vx + b.vz * b.vz);
  };
  assert.ok(speed(2) < speed(12) && speed(12) < speed(24));
  assert.ok(speed(24) < 21);
});

test('by itself the throw goes to somebody who is in front; the aim chooses another', () => {
  const s = start();
  const team = s.men.map((p) => p.team);
  Object.assign(s.men[0]!, { x: 0, z: 4 });
  Object.assign(s.men[1]!, { x: 0.5, z: -3 });
  Object.assign(s.men[3]!, { x: -4, z: -6 });
  Object.assign(s.men[5]!, { x: 4.5, z: -8 });
  Object.assign(s.men[7]!, { x: 3, z: -8 });
  assert.equal(target(s.men, team, 0, 0, 0), 1);
  assert.equal(target(s.men, team, 0, -40, -100), 3);
  assert.equal(target(s.men, team, 0, 100, 0), -1);
});

test('a pass reaches the teammate, and helps them: both are paid', () => {
  const s = start();
  Object.assign(s.men[0]!, { x: -3, z: 5, h: 0 });
  Object.assign(s.balls[0]!, { s: 1, by: 0, c: 0 });
  Object.assign(s.men[2]!, { x: 3, z: 5 });
  idle(s, 1, [100, 0, BTN.pass, 0, 0]);
  idle(s, 32);
  assert.equal(s.balls[0]!.by, 2);
  assert.equal(s.men[2]!.h, 0);
  assert.equal(s.men[2]!.from, 0);
  assert.ok(said(s, 'got'));
});

test('a ball from the opening rush must be carried back before it is thrown', () => {
  const s = start();
  Object.assign(s.men[0]!, { x: 0, z: 0.5 });
  s.balls.forEach((b, i) => { b.x = i * 2 - 4; });
  idle(s, 2);
  assert.ok(s.men[0]!.h >= 0);
  const b = s.balls[s.men[0]!.h]!;
  assert.equal(b.c, 1);
  idle(s, 3, [0, 0, BTN.main, 0, 0]);
  idle(s, 8);
  assert.equal(b.s, 1, 'still in the hands');
  idle(s, 40, [0, 100, 0, 0, 0]);
  assert.ok(s.men[0]!.z > ATTACK);
  assert.equal(b.c, 0);
});

test('nobody keeps a ball for ever', () => {
  const s = start();
  Object.assign(s.men[0]!, { x: 0, z: 6, h: 0 });
  Object.assign(s.balls[0]!, { s: 1, by: 0, c: 0 });
  idle(s, TIME.hold + 3);
  assert.ok(said(s, 'late'));
  assert.equal(s.balls[0]!.s, 0);
});

test('a catch brings a teammate back only when the room asks for it', () => {
  for (const rescue of [true, false]) {
    const s = start({ rescue });
    Object.assign(s.men[2]!, { m: 5, gone: 200 });
    incoming(s, 5);
    idle(s, 7);
    idle(s, 14, [0, 0, BTN.main, 0, 0]);
    assert.equal(standing(s.men[2]!), rescue);
  }
});

test('time: more players left wins the round; as many, and the halves shrink until it is decided', () => {
  const more = start({ seconds: 60 });
  more.men[1]!.m = 5;
  more.left = 2;
  idle(more, 3);
  assert.equal(more.last, 0);
  assert.deepEqual(more.wins, [1, 0]);
  const same = start({ seconds: 60 });
  same.left = 2;
  idle(same, 300);
  assert.equal(same.ph, 'play');
  assert.ok(same.back < COURT.z - 1);
  assert.ok(same.men.every((p) => Math.abs(p.z) <= same.back + 0.02));
  idle(same, TIME.extra);
  assert.equal(same.last, -1);
});

test('whole matches of computers: they end, nobody leaves their half, the numbers are finite, no side is favoured', () => {
  const wins = [0, 0];
  for (const level of ['easy', 'medium', 'hard'] as BotLevel[]) for (let g = 0; g < 14; g += 1) {
    const rand = seeded(g * 7919 + 1);
    const settings: ArenaSettings = { size: 2 + (g % 3), wins: 1 + (g % 3), balls: [3, 5, 6][g % 3]!, rescue: g % 2 === 0 };
    const s = G.create(settings, G.seats(settings, 1), g + 5);
    const memory = s.men.map(() => ({}));
    while (!G.over(s)) {
      G.step(s, s.men.map((_, i) => { const input = G.bot(s, i, level, memory[i]!, rand); assert.ok(G.clean([...input]), `a legal input: ${input}`); return input; }));
      assert.ok(s.k < 30 * 60 * 14, 'it ends');
      for (const p of s.men) { assert.ok(Number.isFinite(p.x + p.y + p.z + p.r)); if (standing(p)) assert.ok(p.z * half(p.team) >= LINE - 1e-9 && Math.abs(p.x) <= COURT.x); }
      for (const b of s.balls) assert.ok(Math.abs(b.x) <= BOARDS.x && Math.abs(b.z) <= BOARDS.z && b.y >= 0);
      for (const [i, b] of s.balls.entries()) if (b.s === 1) assert.equal(s.men[b.by]!.h, i);
      for (const [i, p] of s.men.entries()) if (p.h >= 0) assert.equal(s.balls[p.h]!.by, i);
    }
    const r = G.result(s);
    assert.ok(r.score.every((x) => Number.isInteger(x) && x >= 0 && x < 99_999));
    assert.ok(r.side!.length <= s.men.length / 2);
    if (r.side!.length) wins[s.men[r.side![0]!]!.team]! += 1;
    assert.ok(Object.keys(r.stats).length <= 12);
  }
  assert.ok(Math.min(...wins) > 10, String(wins));
});

test('the same seed plays the same match', () => {
  const play = (): string => { const s = G.create({}, 8, 77); const rand = seeded(5); const memory = s.men.map(() => ({})); for (let i = 0; i < 1500; i += 1) G.step(s, s.men.map((_, n) => G.bot(s, n, 'medium', memory[n]!, rand))); return JSON.stringify(s); };
  assert.equal(play(), play());
});

test('inputs from the network are checked', () => {
  assert.deepEqual(G.clean([0, 100, 31, -100, 5]), [0, 100, 31, -100, 5]);
  for (const bad of [null, [0, 0, 0], [0, 0, 32, 0, 0], [101, 0, 0, 0, 0], [0, 0, 0, 0, 0.5], [0, 0, 0, 0, 'x'], [0, 0, -1, 0, 0]]) assert.equal(G.clean(bad), null);
});

test('on a slow line: my own body and the balls in the air stand where the server will have them', () => {
  const s = start();
  const settings = 6; // steps there and back
  incoming(s, 9, 13);
  const line = new PartyLine(G, JSON.parse(JSON.stringify(G.view(s, 0))), 0);
  const queue: Input[] = [];
  const mine: Input = [-60, 0, 0, 0, 0];
  for (let i = 0; i < settings; i += 1) { line.advance(1 / 30, mine); queue.push(mine); }
  const ahead = line.shown().v;
  for (const input of queue) idle(s, 1, input);
  const real = G.view(s, 0);
  assert.ok(Math.abs(ahead.balls[0]!.z - real.balls[0]!.z) < 0.02, `${ahead.balls[0]!.z} ${real.balls[0]!.z}`);
  assert.ok(Math.abs(ahead.balls[0]!.y - real.balls[0]!.y) < 0.02);
  assert.ok(Math.abs(ahead.own!.x - real.own!.x) < 1e-6);
});

test('my throw leaves my hand on my own phone at once, and does not fly through somebody it reached', () => {
  const s = start();
  Object.assign(s.men[0]!, { x: 0, z: 4, h: 0 });
  Object.assign(s.balls[0]!, { s: 1, by: 0, c: 0 });
  Object.assign(s.men[1]!, { x: 0, z: -2 });
  const v = JSON.parse(JSON.stringify(G.view(s, 0))) as ReturnType<typeof G.view>;
  for (let i = 0; i < 20; i += 1) G.predict(v, [0, 0, BTN.main, 0, 0]);
  for (let i = 0; i < 26; i += 1) G.predict(v, REST);
  const b = v.balls[0]!;
  assert.equal(b.s, 2);
  assert.ok(b.z < 0 && b.z > -2.6, `waits at the body: ${b.z}`);
});

test('against the computer on the phone', () => {
  const s = G.create({ wins: 1 }, 8, 9);
  const solo = new PartySolo(G, s, Array.from({ length: 7 }, () => 'medium' as BotLevel), seeded(3));
  for (let i = 0; i < 30 * 200 && !G.over(s); i += 1) solo.advance(1 / 30, REST);
  assert.ok(G.over(s));
  assert.equal(solo.shown().at.length, 8);
  assert.ok(REACH.catch > REACH.pick && WINDOW.easy! > WINDOW.hard!);
});
