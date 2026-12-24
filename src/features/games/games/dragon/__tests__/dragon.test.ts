import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PartyMatch } from '../../../kit/arena/party.ts';
import { readResult } from '../../../kit/arena/referee.ts';
import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { COLS, EYRIE, LEDGE, NOTHING, TILES, groundAt, nestEdge, nestMid, startOf, tileX, tileZ } from '../engine/course.ts';
import { EYE, LANE, REST, TAIL, WALL, burns, frontZ, lasts, marks, aims } from '../engine/drakes.ts';
import { BTN, GLASS, HZ, POINTS, PUSH, SPEED, TIME, dragonSim as sim, drive, type Man, type State } from '../engine/sim.ts';

const idle: Input = [0, 0, 0];
const all = (s: State, i: Input = idle): Input[] => s.men.map(() => i);
function play(seed: number, level: BotLevel, each?: (s: State) => void, settings: Record<string, string | number> = { minutes: 3 }): State {
  const s = sim.create(settings, 8, seed);
  const rand = seeded(seed);
  const memory = s.men.map(() => ({}));
  for (let k = 0; k < HZ * 400 && !sim.over(s); k += 1) { sim.step(s, s.men.map((_, i) => sim.bot(s, i, level, memory[i]!, rand))); each?.(s); }
  return s;
}
/** The match is running; nobody has moved, no dragon comes by itself. */
function ready(settings: Record<string, string | number> = {}, seats = 4): State {
  const s = sim.create(settings, seats, 3);
  for (let i = 0; i < TIME.intro; i += 1) sim.step(s, all(s));
  assert.equal(s.ph, 'play');
  s.drakes[0]!.t = 1e6;
  return s;
}
const onGlass = (s: State, seat: number, n: number): void => { Object.assign(s.men[seat]!, { x: tileX(n), z: tileZ(n), y: 0, g: TILES + n, off: 0, safe: 0 }); };
const real = (s: State, row: number): number => row * COLS + [0, 1, 2].find((c) => c !== s.fake[row])!;
const false_ = (s: State, row: number): number => row * COLS + s.fake[row]!;
const inTheNest = (s: State, seat: number, x: number, dz = 2.6): void => { Object.assign(s.men[seat]!, { x, z: nestMid(s.rows) + dz, y: 0, g: EYRIE, off: 0, safe: 0, vx: 0, vz: 0 }); };

describe('dragon: the course', () => {
  it('ledge, glass and nest lie where they should, with gaps nobody can walk over', () => {
    for (const rows of [10, 12, 15]) {
      for (let seat = 0; seat < 8; seat += 1) assert.equal(groundAt(...startOf(seat, 8), rows), LEDGE);
      for (let n = 0; n < rows * COLS; n += 1) assert.equal(groundAt(tileX(n), tileZ(n), rows), TILES + n);
      for (let r = 0; r < rows; r += 1) assert.equal(groundAt(0, tileZ(r * COLS) + 1.4, rows), NOTHING);
      assert.equal(groundAt(1.4, tileZ(3), rows), NOTHING);
      assert.equal(groundAt(0, nestEdge(rows) + 0.4, rows), NOTHING);
      for (const x of [-2.8, 0, 2.8]) assert.equal(groundAt(x, nestEdge(rows) - 0.5, rows), EYRIE);
      assert.equal(groundAt(4.4, nestEdge(rows) - 8.4, rows), NOTHING, 'round corners');
    }
  });
});

describe('dragon: the rules', () => {
  it('a whole match of computers ends in time and plays the same again', () => {
    const one = play(5, 'medium', (s) => { for (const p of s.men) assert.ok(Number.isFinite(p.x + p.y + p.z) && p.y > -30 && p.r >= -3.15 && p.r <= 3.15); });
    assert.ok(sim.over(one));
    assert.ok(one.k <= 3 * 60 * HZ + TIME.intro + 1);
    assert.deepEqual(play(5, 'medium'), one);
    const r = sim.result(one);
    assert.equal(r.score.length, 8);
    assert.ok(readResult({ over: true, how: 'played', ...r }, 8, 99_999));
  });
  it('people get to the nest and are thrown out of it at every level and temper', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) for (const temper of ['calm', 'wild'] as const) {
      let there = 0; let falls = 0; let drops = 0;
      for (let seed = 1; seed <= 4; seed += 1) { const r = sim.result(play(seed, level, undefined, { minutes: 3, temper })); there += r.stats.secs!.filter((x) => x > 0).length; falls += r.stats.falls!.reduce((a, b) => a + b, 0); drops += r.stats.drops!.reduce((a, b) => a + b, 0); }
      assert.ok(there >= 12 && falls >= 20 && drops >= 8, `${level} ${temper}: ${there} there, ${falls} falls, ${drops} drops`);
    }
  });
  it('every row has one false glass; it cracks, breaks and drops who stands on it, the others hold', () => {
    const s = ready();
    assert.ok(s.fake.every((c) => c >= 0 && c < 3));
    onGlass(s, 0, real(s, 0)); onGlass(s, 1, false_(s, 1));
    const gone = false_(s, 1);
    sim.step(s, all(s));
    assert.equal(s.glass[real(s, 0)], GLASS.proven);
    assert.equal(s.glass[gone], GLASS.cracking);
    // nobody jumps off cracking glass
    for (let i = 0; i < TIME.crack + 12; i += 1) sim.step(s, s.men.map((_, n) => (n === 1 ? [0, -100, i % 2 ? BTN.jump : 0] : idle)));
    assert.equal(s.glass[gone], GLASS.gone);
    assert.ok(s.men[1]!.out > 0);
    assert.equal(s.men[1]!.falls, 1);
    assert.equal(s.men[0]!.g, TILES + real(s, 0));
    for (let i = 0; i <= TIME.back; i += 1) sim.step(s, all(s));
    assert.equal(s.men[1]!.g, LEDGE, 'back at the start');
    assert.equal(s.glass[gone], GLASS.gone, 'the hole stays');
  });
  it('after half a minute all glass is back and mixed again; who stands on glass keeps it', () => {
    const s = ready();
    const old = [...s.fake];
    const mine = real(s, 4);
    s.glass[7] = GLASS.gone;
    onGlass(s, 0, mine);
    s.renew = 2;
    sim.step(s, all(s)); sim.step(s, all(s));
    assert.equal(s.glass[7], GLASS.whole);
    assert.notDeepEqual(s.fake, old);
    assert.notEqual(s.fake[4], mine % COLS);
    for (let i = 0; i < 30; i += 1) sim.step(s, all(s));
    assert.equal(s.men[0]!.g, TILES + mine);
    assert.equal(s.every, 30 * HZ);
    for (let seed = 1; seed < 20; seed += 1) { const t = ready(); for (let c = 0; c < 3; c += 1) onGlass(t, c, 6 + c); t.rng = seed; t.renew = 1; sim.step(t, all(t)); assert.equal(t.fake[2], -1, 'three people in one row: none of theirs is false'); }
  });
  it('a gap is jumped, never walked', () => {
    for (const jumps of [true, false]) {
      const s = ready();
      const n = real(s, 0);
      Object.assign(s.men[0]!, { x: tileX(n), z: 1 });
      for (let i = 0; i < 40; i += 1) { const p = s.men[0]!; sim.step(s, s.men.map((_, k) => (k === 0 ? [0, p.z < -1.8 && p.g !== NOTHING ? 0 : -100, jumps && p.z < 0.3 && p.g === LEDGE && i % 2 ? BTN.jump : 0] : idle))); }
      if (jumps) assert.equal(s.men[0]!.g, TILES + n); else assert.ok(s.men[0]!.falls === 1);
    }
  });
  it('a push throws who stands in front, not who stands behind or is protected, and counts when they fall', () => {
    for (const [dz, safe, hit] of [[-0.8, 0, true], [0.8, 0, false], [-0.8, 60, false]] as const) {
      const s = ready();
      const n = real(s, 3);
      onGlass(s, 0, n); onGlass(s, 1, n);
      Object.assign(s.men[0]!, { z: tileZ(n) + 0.2, r: Math.PI }); Object.assign(s.men[1]!, { z: tileZ(n) + 0.2 + dz, safe });
      for (let i = 0; i < 40; i += 1) sim.step(s, s.men.map((_, k) => (k === 0 ? [0, 0, BTN.push] : idle)));
      assert.equal(s.men[1]!.falls, hit ? 1 : 0);
      assert.equal(s.men[0]!.drops, hit ? 1 : 0);
    }
    assert.ok(PUSH.reach < 1.5);
  });
  it('the button held glides: longer in the air, easily to another column, never over a whole row', () => {
    const body = (n: number, z: number): Man => ({ x: tileX(n), z, y: 0, vx: 0, vz: -SPEED.run, vy: 0, r: Math.PI, m: 1, b: 0, g: TILES + n, off: 0, want: 0, cp: 0, stun: 0, safe: 0, out: 0 });
    /** Steps in the air and how far to the side, over nothing at all. */
    const leap = (held: boolean, side: number) => {
      const p = body(10, tileZ(10) - 0.9);
      let steps = 0;
      do { drive(p, [steps < 4 ? 0 : side, -100, held || steps === 0 ? BTN.jump : 0], 12, () => (steps < 1 ? GLASS.whole : GLASS.gone), false); steps += 1; } while (p.y > 0);
      return { steps, x: p.x - tileX(10) };
    };
    assert.ok(leap(true, 0).steps >= leap(false, 0).steps + 5, 'gliding lasts longer');
    assert.ok(leap(true, 100).x > 1.8 && leap(true, 100).x > leap(false, 100).x + 0.3, 'and carries over to the next column');
    let most = 0;
    for (let at = 0; at < 30; at += 1) for (let hold = 0; hold < 45; hold += 3) {
      const p = body(10, tileZ(10) + 0.9);
      for (let k = 0; k < 90 && p.out === 0; k += 1) {
        const jumped = k > at + 3;
        drive(p, [0, -100, k >= at && k - at <= hold ? BTN.jump : 0], 12, () => GLASS.whole, false);
        if (jumped && p.g >= TILES) { most = Math.max(most, Math.floor((p.g - TILES) / COLS) - 3); if (p.off === 0) break; }
      }
    }
    assert.equal(most, 1, 'the next row, not the one behind it');
  });
  it('who is pushed shoots backwards, facing the one who pushed', () => {
    const s = ready();
    Object.assign(s.men[0]!, { x: 0, z: 5, r: Math.PI }); Object.assign(s.men[1]!, { x: 0, z: 4.2, safe: 0, r: Math.PI });
    for (const i of [2, 3]) s.men[i]!.x = 3.5;
    const from = s.men[1]!.z;
    for (let i = 0; i < 30; i += 1) sim.step(s, s.men.map((_, k) => (k === 0 ? [0, 0, BTN.push] : idle)));
    assert.ok(Math.cos(s.men[1]!.r) > 0.9, 'looks at who pushed');
    assert.ok(s.men[1]!.z < from - 1.5 && s.men[1]!.falls === 0, `far: ${from - s.men[1]!.z}`);
  });
  it('a fall lasts long enough to be seen, and does not carry anybody away', () => {
    const s = ready();
    Object.assign(s.men[0]!, { x: 0, z: -0.45, y: -0.3, vx: 0, vz: -PUSH.power, g: NOTHING, off: 9 });
    let deep = 0;
    let far = 0;
    let steps = 0;
    do { sim.step(s, all(s)); steps += 1; if (s.men[0]!.out > 0) { deep = Math.min(deep, s.men[0]!.y); far = Math.min(far, s.men[0]!.z); } } while (s.men[0]!.out > 0 || steps < 9);
    assert.ok(deep < -13, `down to the lake: ${deep}`);
    assert.ok(far > -6.5, `not far away: ${far}`);
    assert.equal(s.men[0]!.g, LEDGE);
  });
  it('places are the order of arrival of who stands in the nest at the end; who is thrown out loses theirs', () => {
    const s = ready();
    for (const i of [2, 0, 1]) { inTheNest(s, i, i * 1.2 - 1.2, 3.2); sim.step(s, all(s)); }
    assert.deepEqual(sim.view(s, 3).order, [2, 0, 1]);
    assert.ok(s.men[2]!.safe > 0, 'nobody is pushed out in the moment of arriving');
    Object.assign(s.men[2]!, { x: 9 });
    for (let i = 0; i < 10; i += 1) sim.step(s, all(s));
    assert.deepEqual(sim.view(s, 3).order, [0, 1]);
    s.left = 1;
    sim.step(s, all(s));
    assert.ok(sim.over(s));
    const r = sim.result(s);
    assert.equal(r.won, 0);
    assert.deepEqual(r.score.slice(0, 2), [POINTS[0], POINTS[1]]);
    assert.deepEqual(r.stats.nest, [1, 2, 0, 0]);
    assert.ok(r.score[2]! < 100 && r.score[3]! < 100);
  });
  it('when everybody has arrived the match ends early after a last brawl, unless somebody is thrown out', () => {
    const s = ready();
    for (let i = 0; i < 4; i += 1) inTheNest(s, i, i * 1.5 - 2.2, 3.4);
    sim.step(s, all(s)); sim.step(s, all(s));
    assert.ok(s.brawl > 0);
    Object.assign(s.men[3]!, { x: 9 });
    for (let i = 0; i < 12; i += 1) sim.step(s, all(s));
    assert.equal(s.brawl, 0);
    inTheNest(s, 3, 2.3, 3.4); s.men[3]!.out = 0;
    for (let i = 0; i < TIME.brawl + 5; i += 1) sim.step(s, all(s));
    assert.ok(sim.over(s));
    assert.ok(s.left <= 0);
  });
});

describe('dragon: the dragons', () => {
  const attack = (s: State, kind: number, a: number): void => { Object.assign(s.drakes[0]!, { kind, a, t: 0, warn: 30 }); };
  it('fire burns only what it announced, and only after the warning', () => {
    for (const [kind, a] of [[LANE, 0], [LANE, 2], [WALL, 4], [EYE, 1], [EYE, -1]] as const) for (let at = -5; at < lasts(kind, 12) + 5; at += 3) for (let x = -4; x <= 4; x += 0.8) for (let z = 1; z > -46; z -= 0.7) if (burns({ kind, a }, at, x, z, 12)) { assert.ok(at >= 0); assert.ok(aims({ kind, a }, x, z, 12), `${kind} ${a} ${x} ${z}`); }
    assert.equal(Array.from({ length: 36 }, (_, n) => marks({ kind: LANE, a: 1 }, n)).filter(Boolean).length, 12);
    assert.equal(Array.from({ length: 36 }, (_, n) => marks({ kind: WALL, a: 3 }, n)).filter(Boolean).length, 6);
  });
  it('who stays is burnt, who changes the column is not', () => {
    const s = ready();
    onGlass(s, 0, 9 + 0); onGlass(s, 1, 9 + 1);
    s.fake = s.fake.map(() => -1);
    attack(s, LANE, 0);
    for (let i = 0; i < 30; i += 1) { sim.step(s, all(s)); assert.equal(s.men[0]!.out, 0, 'not during the warning'); }
    for (let i = 0; i < lasts(LANE, s.rows) + 2 && s.men[0]!.falls === 0; i += 1) sim.step(s, all(s));
    assert.equal(s.men[0]!.falls, 1);
    assert.equal(s.men[1]!.falls, 0);
  });
  it('the tail is jumped; who stands is swept', () => {
    for (const jumps of [true, false]) {
      const s = ready();
      s.fake = s.fake.map(() => -1);
      onGlass(s, 0, 16);
      attack(s, TAIL, 0);
      let swept = false;
      for (let i = 0; i < 30 + lasts(TAIL, s.rows); i += 1) {
        const at = s.drakes[0]!.t - 30;
        const time = (s.men[0]!.z - frontZ(TAIL, at, s.rows)) / 7.6;
        sim.step(s, s.men.map((_, k) => (k === 0 && jumps && time < 0.25 && time > 0 ? [0, 0, BTN.jump] : idle)));
        if (s.ev.some((e) => e[0] === s.k && e[1] === 'swept')) swept = true;
      }
      assert.equal(swept, !jumps);
    }
  });
  it('in the nest only one half burns', () => {
    const s = ready();
    inTheNest(s, 0, -2.6); inTheNest(s, 1, 2.6);
    s.men[0]!.there = s.men[1]!.there = 5;
    attack(s, EYE, -1);
    for (let i = 0; i < 30 + lasts(EYE, s.rows); i += 1) sim.step(s, all(s));
    assert.equal(s.men[0]!.falls, 1);
    assert.equal(s.men[1]!.falls, 0);
  });
  it('the first seconds are quiet, the last minute has two dragons, and attacks end', () => {
    let first = 1e9; let two = 1e9; let long = 0;
    const s = play(8, 'medium', (x) => { if (x.drakes[0]!.kind !== REST) first = Math.min(first, x.k); if (x.drakes.length > 1) two = Math.min(two, x.k); for (const d of x.drakes) if (d.kind !== REST) long = Math.max(long, d.t); }, { minutes: 3, temper: 'wild' });
    assert.ok(first >= TIME.intro + TIME.quiet);
    if (s.k > TIME.intro + 121 * HZ) assert.ok(two >= TIME.intro + 119 * HZ);
    assert.ok(long < 12 * HZ);
  });
});

describe('dragon: what a phone is told', () => {
  it('never which glass is false; and the computers do not know either', () => {
    const s = ready();
    const before = JSON.stringify(sim.view(s, 0));
    const choices = () => { const rand = seeded(4); const m = s.men.map((_, i) => ({ to: -1, since: 0, row: -1, wait: i })); return s.men.map((_, i) => sim.bot(s, i, 'hard', m[i]!, rand)); };
    const chosen = choices();
    s.fake = s.fake.map((c) => (c + 1) % 3);
    assert.equal(JSON.stringify(sim.view(s, 0)), before);
    assert.deepEqual(choices(), chosen);
    assert.ok(!before.includes('fake'));
  });
  it('without footprints nobody learns which glass has held', () => {
    const s = ready({ prints: 'off' });
    onGlass(s, 0, real(s, 0));
    sim.step(s, all(s));
    const v = sim.view(s, 1);
    assert.equal(v.glass, '0'.repeat(36));
    assert.ok(!v.ev.some((e) => e[1] === 'proven'));
    assert.ok(sim.view(ready(), 1).glass.length === 36);
  });
  it('inputs from outside are checked', () => {
    for (const bad of [null, [], [0, 0], [101, 0, 0], [0, 0, 4], [0.5, 0, 0], ['1', 0, 0], [0, 0, -1]]) assert.equal(sim.clean(bad), null);
    assert.deepEqual(sim.clean([100, -100, 3]), [100, -100, 3]);
  });
  it('a phone moves its own body exactly as the server does, over glass that holds', () => {
    const s = ready();
    s.fake = s.fake.map(() => -1);
    const v = JSON.parse(JSON.stringify(sim.view(s, 0))) as ReturnType<typeof sim.view>;
    for (let i = 0; i < 90; i += 1) {
      const input: Input = [i % 40 < 20 ? 10 : -10, -100, i % 9 === 0 ? BTN.jump : 0];
      sim.predict(v, input);
      sim.step(s, s.men.map((_, k) => (k === 0 ? input : idle)));
    }
    assert.ok(Math.abs(v.own!.x - s.men[0]!.x) < 1e-9 && Math.abs(v.own!.z - s.men[0]!.z) < 1e-9 && v.own!.g === s.men[0]!.g);
  });
  it('a picture for a phone stays small', () => {
    let most = 0;
    const m = new PartyMatch(sim, { minutes: 3 }, ['a', 'b'], 3, 0, seeded(2));
    m.join('a', '', (t) => { most = Math.max(most, t.length); }, 0); m.join('b', '', () => {}, 0);
    for (let i = 0; i < 60 * 60; i += 1) m.tick(i * 16);
    assert.ok(most > 400 && most < 2200, `${most}`);
  });
});
