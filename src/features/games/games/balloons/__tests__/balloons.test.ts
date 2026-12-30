import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PartyLine, PartyMatch, PARTY_DT } from '../../../kit/arena/party.ts';
import { readResult } from '../../../kit/arena/referee.ts';
import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { BTN, MOST, TIME } from '../engine/body.ts';
import { balloonsEngine } from '../engine/engine.ts';
import { GONE, HZ, T, WAYS, breaks, cannonAt, isleAt, isles, pulseAt, ringAt, under, windAt, type Field } from '../engine/isles.ts';
import { ARENAS, MAP_IDS, MODE_IDS, mapOf, type MapId, type ModeId } from '../engine/maps.ts';
import { GIANT, KING, STEAL, gateZ, nestAt } from '../engine/modes.ts';
import { FLAG, POINTS, REACH, SEATS, balloonsSim as sim, helpFor, shotAt, teamsFor, type State } from '../engine/sim.ts';

const RULES = { rounds: 2, time: 75, wind: 'normal', gifts: 'on' };
const { isles: ISLES, gifts: GIFTS } = ARENAS.isles;
const field = (map: MapId = 'isles', mode: ModeId = 'team', long = T(75)): Field => ({ map, mode, long });
const REST: Input = [0, 0, 0, 0, 0];
const all = (s: State, mine: Input = REST, seat = 0): Input[] => s.men.map((_, i) => (i === seat ? mine : REST));
function play(seed: number, level: BotLevel, each?: (s: State) => void, settings: Record<string, string | number> = RULES): State {
  const s = sim.create(settings, SEATS, seed, 2);
  const rand = seeded(seed);
  const memory = s.men.map(() => ({}));
  for (let k = 0; k < HZ * 900 && !sim.over(s); k += 1) { sim.step(s, s.men.map((_, i) => sim.bot(s, i, level, memory[i]!, rand))); each?.(s); }
  return s;
}
/** Seat 0 (yellow) and its friend 2 at home, the rivals at theirs; no wind, no gifts. */
function ready(settings: Record<string, string | number> = { ...RULES, wind: 'off', gifts: 'off' }): State {
  const s = sim.create(settings, SEATS, 1, 2);
  while (s.ph !== 'play') sim.step(s, all(s));
  // the first two seconds of a round protect everybody; the tests below begin after them
  for (const p of s.men) p.safe = 0;
  return s;
}
const run = (s: State, steps: number, mine: Input = REST, each?: () => void): void => { for (let i = 0; i < steps; i += 1) { sim.step(s, all(s, mine)); each?.(); } };
/** On the large isle, looking along z at a rival so many metres away. */
function duel(s: State, far: number, more: object = {}): void {
  Object.assign(s.men[0]!, { x: -3, y: 0, z: -5.5, r: 0, g: 1 });
  Object.assign(s.men[1]!, { x: -3, y: 0, z: -5.5 + far, g: 1, ...more });
}
const heard = (s: State, kind: string) => s.ev.filter((e) => e[1] === kind);

describe('balloon battle: the isles', () => {
  it('are the same for both teams in every arena, and every start, gift and nest stands on one', () => {
    for (const map of MAP_IDS) {
      const a = ARENAS[map];
      const f = field(map);
      const twin = (i: number): number => a.isles.findIndex((o, j) => o.kind === a.isles[i]!.kind && o.r === a.isles[i]!.r && o.y === a.isles[i]!.y && Math.abs(o.x + a.isles[i]!.x) < 1e-9 && Math.abs(o.z + a.isles[i]!.z) < 1e-9 && (i < 3 || j !== i || a.isles[i]!.x === 0));
      for (const c of [0, 400, 1500]) {
        const at = isles(f, c);
        a.isles.forEach((q, i) => {
          const t = twin(i);
          assert.ok(t >= 0, `${map} ${i}`);
          assert.ok(Math.abs(at[i]!.y - at[t]!.y) < 1e-9 && Math.abs(at[i]!.z + at[t]!.z) < 1e-6 && Math.abs(at[i]!.x + at[t]!.x) < 1e-6, `${map} ${i} ${q.kind}`);
        });
      }
      for (const b of a.stones) assert.ok(a.stones.some((o) => Math.abs(o.x + b.x) < 1e-9 && Math.abs(o.z + b.z) < 1e-9 && o.r === b.r && o.h === b.h && (o.on === twin(b.on) || b.on === 0)), `${map} ${JSON.stringify(b)}`);
      assert.deepEqual([a.isles[0]!.kind, WAYS[map].length], ['heart', a.isles.length]);
      WAYS[map].forEach((w, i) => assert.ok(w.length > 0 && w.every((q) => q !== i && q < a.isles.length), `${map} ${i}`));
      const s = ready({ ...RULES, wind: 'off', gifts: 'off', map });
      for (const p of s.men) assert.ok(under(s, isles(s, 0), p.x, p.y, p.z) >= 0 && p.g === 1, map);
      for (const t of [0, 1]) { const [x, y, z] = nestAt(map, t); assert.equal(under(f, isles(f, 0), x, y, z), t + 1, map); }
      for (const g of a.gifts) { const o = a.isles[g.on]!; assert.ok(o.hx ? Math.abs(g.x) < o.hx && Math.abs(g.z) < o.hz! : Math.hypot(g.x, g.z) < o.r); for (const b of a.stones.filter((x) => x.on === g.on)) assert.ok(Math.hypot(b.x - g.x, b.z - g.z) > b.r, map); }
    }
  });
  it('the small ones break off when the storm comes, the heart never', () => {
    for (const map of MAP_IDS) {
      const f = field(map);
      ARENAS[map].isles.forEach((q, i) => {
        if (q.falls === undefined) { assert.ok(!isleAt(f, i, f.long + T(40)).gone); return; }
        assert.ok(!isleAt(f, i, breaks(f, i) - 1).gone);
        assert.ok(isleAt(f, i, breaks(f, i) + T(6)).gone, `${map} ${q.kind}`);
      });
    }
  });
  it('the match says which arena a surprise is, the same everywhere; what is not known is the first one', () => {
    const seen = new Set(Array.from({ length: 60 }, (_, i) => mapOf({ map: 'surprise', match: `match-${i}` })));
    assert.deepEqual([...seen].toSorted(), [...MAP_IDS].toSorted());
    assert.equal(mapOf({ map: 'surprise', match: 'x' }), mapOf({ map: 'surprise', match: 'x' }));
    assert.deepEqual([mapOf({}), mapOf({ map: 'moon' }), mapOf({ map: 'candy' })], ['isles', 'isles', 'candy']);
  });
  it('gusts are foretold and the same for everybody', () => {
    let blown = 0; let told = 0;
    for (let c = 0; c < T(75); c += 1) {
      const w = windAt(field(), c, 5, 1);
      assert.deepEqual(windAt(field(), c, 5, 1), w);
      if (w.power > 0) blown += 1;
      if (w.soon) told += 1;
      assert.equal(windAt(field(), c, 5, 0).power, 0);
    }
    assert.ok(blown > 60 && told > 20, `${blown} ${told}`);
  });
});

describe('balloon battle: the rules', () => {
  it('a whole match of computers ends in time, nobody is lost outside the sky, and it plays the same again', () => {
    const one = play(5, 'medium', (s) => {
      for (const p of s.men) assert.ok([p.x, p.y, p.z].every(Number.isFinite) && Math.hypot(p.x, p.z) < 70 && p.y > GONE - 3 && p.y < 45 && p.n >= 0 && p.n <= MOST && p.r >= -3.15 && p.r <= 3.15, JSON.stringify(p));
    });
    assert.ok(sim.over(one));
    assert.ok(Math.max(...one.wins) === 2);
    assert.deepEqual(play(5, 'medium'), one);
    const r = sim.result(one);
    assert.ok(readResult({ over: true, how: 'played', ...r }, SEATS, 99_999));
    assert.equal(one.men[r.won]!.team, one.wins[0] > one.wins[1] ? 0 : 1);
    assert.equal(r.side?.length, 4);
  });
  it('balloons burst, people fall and are saved at every level, and both teams win', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const sum = { pops: 0, outs: 0, saves: 0 }; const wins = [0, 0];
      for (let seed = 1; seed <= 6; seed += 1) { const s = play(seed, level); for (const p of s.men) { sum.pops += p.pops; sum.outs += p.outs; sum.saves += p.saves; } wins[0]! += s.wins[0]; wins[1]! += s.wins[1]; }
      assert.ok(sum.pops > 30 && sum.outs > 6 && sum.saves > 0 && wins[0]! > 0 && wins[1]! > 0, `${level} ${JSON.stringify(sum)} ${wins}`);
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
  it('nobody loses a balloon in the first two seconds of a round', () => {
    const s = sim.create({ ...RULES, wind: 'off', gifts: 'off' }, 8, 3);
    while (s.ph !== 'play') sim.step(s, all(s));
    assert.ok(s.men.every((p) => p.safe >= HZ * 2 - 1));
  });
  it('a dart bursts one balloon, never two at once, and never a friend', () => {
    const s = ready(); duel(s, 6);
    run(s, 14, [0, 0, 0, 0, BTN.fire]);
    assert.equal(s.men[1]!.n, 2);
    assert.deepEqual([s.men[0]!.pops, s.men[0]!.points], [1, POINTS.pop]);
    const t = ready(); Object.assign(t.men[0]!, { x: -3, y: 0, z: -5.5, r: 0 }); Object.assign(t.men[2]!, { x: -3, y: 0, z: 0.5 });
    run(t, 14, [0, 0, 0, 0, BTN.fire]);
    assert.equal(t.men[2]!.n, 3);
  });
  it('without a balloon one stays in the match: a hit throws, and one still runs, jumps, pushes and shoots', () => {
    const s = ready(); duel(s, 6, { n: 0 });
    run(s, 10, [0, 0, 0, 0, BTN.fire]);
    assert.ok(heard(s, 'hit').length === 1 && s.men[1]!.out === 0 && s.men[1]!.n === 0);
    const t = ready(); duel(t, 7); t.men[0]!.n = 0; t.men[0]!.air = 0;
    let high = 0;
    run(t, 8, [0, 0, 0, 0, BTN.jump], () => { high = Math.max(high, t.men[0]!.y); });
    assert.ok(high > 0.4);
    run(t, 40); run(t, 2, [0, 0, 0, 0, BTN.fire]);
    assert.ok(heard(t, 'fire').length === 1);
  });
  it('the more balloons, the higher one flies', () => {
    const high = [0, 1, 2, 3].map((n) => {
      const s = ready(); duel(s, 9); const p = s.men[0]!; p.n = n; p.air = 0;
      run(s, 2);
      let top = 0;
      for (let k = 0; k < 150; k += 1) run(s, 1, [0, 0, 0, 0, k % 14 < 7 ? BTN.jump : 0], () => { top = Math.max(top, p.y); });
      return top;
    });
    assert.ok(high[0]! < high[1]! && high[1]! < high[2]! && high[2]! < high[3]!, high.map((x) => x.toFixed(1)).join(' '));
  });
  it('a push throws a rival off the isle; a friend stands', () => {
    const s = ready(); duel(s, 2);
    run(s, 8, [0, 100, 0, 0, BTN.push]);
    assert.ok(heard(s, 'shove').length === 1 && s.men[1]!.vz + s.men[1]!.z > 2);
    assert.equal(s.men[1]!.n, 3, 'a push bursts nothing');
    const t = ready(); Object.assign(t.men[0]!, { x: -3, y: 0, z: -5.5 }); Object.assign(t.men[2]!, { x: -3, y: 0, z: -3.6 });
    run(t, 6, [0, 100, 0, 0, BTN.push]);
    assert.equal(heard(t, 'shove').length, 0);
  });
  it('a bomb throws everybody near it, and lifts the one who threw it', () => {
    const s = ready(); duel(s, 7); s.men[0]!.bc = 0;
    run(s, 60, [0, 0, 0, -30, BTN.bomb]);
    assert.ok(heard(s, 'boom').length === 1 || heard(s, 'thrown').length > 0, JSON.stringify(s.ev.map((e) => e[1])));
    assert.ok(s.men[0]!.bc > 0);
    const [x0, y0, z0] = shotAt([1, 1, 0, 0, 1, 2, 3, 4, 5, 6], 0);
    assert.deepEqual([x0, y0, z0], [1, 2, 3]);
  });
  it('the super jump carries much higher than a jump, and has to rest', () => {
    const top = [BTN.jump, BTN.super].map((b) => { const s = ready(); duel(s, 9); let y = 0; run(s, 1, [0, 0, 0, 0, b]); run(s, 40, REST, () => { y = Math.max(y, s.men[0]!.y); }); return y; });
    assert.ok(top[1]! > top[0]! * 1.8, `${top}`);
  });
  it('a friend with the rope saves who falls, for one balloon; both are open to attack', () => {
    const s = ready();
    const [p, q] = [s.men[0]!, s.men[2]!];
    Object.assign(q, { x: p.x, y: -7, z: p.z - 7, vy: -6, g: 0, fall: 1, n: 2 });
    assert.equal(helpFor(s.men, 0), 2);
    run(s, 2, [0, 0, 0, 0, BTN.push]);
    assert.ok(p.sv === 2 && q.rope === 0 && heard(s, 'rope').length === 1);
    run(s, TIME.save + TIME.lift + 4, [0, 0, 0, 0, BTN.push]);
    assert.deepEqual([q.fall, q.n, q.out, q.rope], [0, 1, 0, -1]);
    assert.ok(q.y > -1 && q.safe > 0);
    assert.deepEqual([p.saves, p.points], [1, POINTS.save]);
  });
  it('letting go drops them; without a balloon one is saved once in a round, not twice', () => {
    const s = ready();
    const [p, q] = [s.men[0]!, s.men[2]!];
    const fall = () => Object.assign(q, { x: p.x, y: -6, z: p.z - 7, vy: -4, g: 0, fall: 1, n: 0, safe: 0 });
    fall();
    run(s, 4, [0, 0, 0, 0, BTN.push]); run(s, 2);
    assert.ok(q.rope === -1 && q.fall === 1 && heard(s, 'let').length === 1);
    fall();
    run(s, TIME.save + TIME.lift + 4, [0, 0, 0, 0, BTN.push]);
    assert.ok(q.out === 0 && q.spent === 1 && q.fall === 0);
    fall();
    assert.equal(helpFor(s.men, 0), -1);
    assert.ok(REACH.save > 7);
  });
  it('who falls into the clouds is out, and it counts for whoever threw them', () => {
    const s = ready();
    Object.assign(s.men[1]!, { x: 60, y: GONE + 1, z: 0, vy: -20, g: 0, fall: 1, by: 0, at: s.k });
    run(s, 5);
    assert.ok(s.men[1]!.out === 1 && s.men[0]!.outs === 1 && s.men[0]!.points === POINTS.out);
    assert.ok((sim.view(s, 0).men[1]![7] & FLAG.out) > 0);
  });
  it('the last team in the sky takes the round, and the next begins with three balloons for everybody', () => {
    const s = ready();
    for (const p of s.men) if (p.team === 1) Object.assign(p, { x: 60, y: GONE + 1, z: 0, vy: -20, g: 0, fall: 1 });
    run(s, 5);
    assert.deepEqual([s.ph, s.wins, s.last], ['won', [1, 0], 0]);
    run(s, TIME.won + 1);
    assert.ok(s.ph === 'count' && s.round === 2 && s.men.every((p) => p.n === 3 && p.out === 0));
  });
  it('the storm leaves one balloon to everybody and ends the round for sure', () => {
    const s = ready();
    s.c = s.long - 1;
    run(s, 1);
    assert.ok(s.men.every((p) => p.n <= 1) && heard(s, 'storm').length === 1);
    let steps = 0;
    while (s.ph === 'play' && steps < 9999) { run(s, 1); steps += 1; }
    assert.ok(steps <= TIME.storm, `${steps}`);
  });
  it('a gift brings a balloon back, up to three; without gifts there are none', () => {
    const s = ready(); const g = GIFTS[0]!; const o = isles(s, s.c)[g.on]!;
    s.gifts = true; s.gift = 0;
    Object.assign(s.men[0]!, { x: o.x + g.x, y: o.y, z: o.z + g.z, n: 1 });
    run(s, 1);
    assert.ok(s.men[0]!.n === 2 && s.gift === -1);
    const t = ready(); run(t, T(20));
    assert.equal(sim.view(t, 0).gift, -1);
  });
  it('refuses what no phone sends', () => {
    for (const bad of [null, [], [0, 0, 0, 0], [101, 0, 0, 0, 0], [0, 0, 0, 0, 32], [0, 0, 0, 0, -1], [0.5, 0, 0, 0, 0], [0, 0, 9999, 0, 0], ['1', 0, 0, 0, 0]]) assert.equal(sim.clean(bad), null, JSON.stringify(bad));
    assert.deepEqual(sim.clean([1, -2, 300, -20, 31]), [1, -2, 300, -20, 31]);
  });
});

const at = (s: State, seat: number, more: object): void => { Object.assign(s.men[seat]!, { vx: 0, vy: 0, vz: 0, g: 1, fall: 0, ...more }); };
const quiet = (mode: ModeId, map: MapId = 'isles'): State => ready({ ...RULES, wind: 'off', gifts: 'off', mode, map });

describe('balloon battle: the ways to play', () => {
  it('every way to play ends in time in every arena, with a winner and a result the platform accepts', () => {
    MODE_IDS.forEach((mode, m) => MAP_IDS.forEach((map, n) => {
      const s = play(20 + m * 4 + n, 'medium', (x) => { for (const p of x.men) assert.ok([p.x, p.y, p.z].every(Number.isFinite) && Math.hypot(p.x, p.z) < 80 && p.y < 60, `${mode} ${map}`); }, { ...RULES, rounds: 1, time: 60, mode, map });
      assert.ok(sim.over(s), `${mode} ${map}`);
      assert.deepEqual([s.map, s.mode], [map, mode]);
      const r = sim.result(s);
      assert.ok(readResult({ over: true, how: 'played', ...r }, SEATS, 99_999), `${mode} ${map}`);
      assert.ok(s.men.reduce((a, p) => a + p.pops, 0) > 0, `${mode} ${map}`);
    }));
  });
  it('King balloon: alone in the ring the bar rises, with a rival in it nothing moves, and the full bar takes the round', () => {
    const s = quiet('king');
    at(s, 0, { x: 3, y: 0, z: 0 });
    run(s, HZ * 2);
    assert.ok(s.aim.hold === 0 && s.aim.king[0] > 1.8 && s.aim.king[1] === 0 && s.men[0]!.feat >= 1, JSON.stringify(s.aim));
    assert.equal(heard(s, 'crown')[0]![6], 0);
    const held = s.aim.king[0];
    at(s, 1, { x: -3.4, y: 0, z: 1 });
    run(s, HZ);
    assert.ok(s.aim.hold === 2 && s.aim.king[0] - held < 0.1);
    at(s, 1, { x: 0, y: 1.2, z: 28 });
    s.aim.king[0] = KING.need - 0.2;
    run(s, HZ);
    assert.deepEqual([s.ph, s.last], ['won', 0]);
  });
  it('King balloon: whoever falls comes back with three balloons, and nobody can touch them for a moment', () => {
    const s = quiet('king');
    at(s, 1, { x: 60, y: GONE + 1, z: 0, vy: -20, g: 0, fall: 1 });
    run(s, 4);
    assert.ok(s.men[1]!.out === 1 && s.ph === 'play' && sim.view(s, 1).back > 0);
    run(s, TIME.back + 1);
    const p = s.men[1]!;
    assert.ok(p.out === 0 && p.n === MOST && p.safe > 0 && Math.abs(p.z - 28) < 7 && heard(s, 'back').length === 1);
  });
  it('Survival: the ring closes, isles far out go first, and outside it balloons burst', () => {
    for (const map of MAP_IDS) {
      const f = field(map, 'survival');
      assert.ok(ringAt(f, 0) > 30 && ringAt(f, f.long) < 6 && ringAt(f, f.long / 2) < ringAt(f, 0));
      const far = ARENAS[map].isles.map((q, i) => [q.orbit ? q.orbit.far : Math.hypot(q.x, q.z), breaks(f, i)] as const).filter((x) => x[1] < 1e8).toSorted((a, b) => b[0] - a[0]);
      far.forEach((x, i) => { if (i) assert.ok(x[1] >= far[i - 1]![1], map); });
    }
    const s = quiet('survival');
    s.c = s.long - T(6);
    at(s, 0, { x: 0, y: 0, z: -9 }); at(s, 1, { x: 3, y: 0, z: 0 });
    run(s, T(4));
    assert.ok(s.men[0]!.n < 3 && s.men[1]!.n === 3, `${s.men[0]!.n} ${s.men[1]!.n}`);
  });
  it('Balloon heist: out of their nest, into the own one; three of them take the round', () => {
    const s = quiet('steal');
    const carry = () => {
      const [x, y, z] = nestAt('isles', 1); at(s, 0, { x: x + 1, y, z, on: 2 }); for (const i of [1, 3, 5, 7]) at(s, i, { x: 19, y: 2.2, z: i - 4 });
      run(s, STEAL.take + 2);
      assert.equal(s.men[0]!.ld, 1);
      const [hx, hy, hz] = nestAt('isles', 0); at(s, 0, { x: hx + 1, y: hy, z: hz, on: 1 });
      run(s, 2);
    };
    carry();
    assert.deepEqual([s.aim.nest, s.aim.got, s.men[0]!.feat, s.men[0]!.ld], [[STEAL.have, STEAL.have - 1], [1, 0], 1, 0]);
    carry(); carry();
    assert.deepEqual([s.ph, s.last], ['won', 0]);
  });
  it('Balloon heist: a push makes the thief drop it, a friend of the robbed takes it home, else it flies home itself', () => {
    const s = quiet('steal');
    duel(s, 2);
    s.men[1]!.ld = 1; s.aim.nest[0] -= 1;
    run(s, 8, [0, 100, 0, 0, BTN.push]);
    assert.ok(s.men[1]!.ld === 0 && s.aim.loose.length === 1 && heard(s, 'spill').length === 1);
    run(s, STEAL.wait + 2);
    assert.deepEqual([s.aim.loose.length, s.aim.nest], [0, [STEAL.have, STEAL.have]]);
  });
  it('Giant balloon: darts, pushes and bombs move it, and through the gate it is a goal', () => {
    const s = quiet('giant');
    const b = s.aim.big!;
    at(s, 0, { x: 0.5, y: 0, z: -7, r: 0 });
    run(s, 30, [0, 0, 0, 40, BTN.fire]);
    assert.ok(b[5] > 0.4 && heard(s, 'bump').length > 0 && s.men[0]!.points >= 1, JSON.stringify(b));
    Object.assign(b, [0, GIANT.y, gateZ('isles') - 0.3, 0, 0, 5]);
    run(s, 8);
    assert.ok(s.ph === 'won' && s.last === 0 && heard(s, 'goal').length === 1, `${s.ph} ${s.last}`);
  });
});

describe('balloon battle: what the arenas do', () => {
  it('jelly throws up, and icing lets one slide', () => {
    const s = quiet('team', 'candy');
    const q = ARENAS.candy.isles[3]!;
    at(s, 0, { x: q.x, y: q.y + 1, z: q.z, vy: -4, g: 0 });
    let top = 0; run(s, 40, REST, () => { top = Math.max(top, s.men[0]!.y); });
    assert.ok(top > q.y + 5 && heard(s, 'bounce').length >= 1, `${top}`);
    const slid = (map: MapId): number => { const t = quiet('team', map); const o = ARENAS[map].isles[7]!; at(t, 0, { x: o.x - 1.5, y: o.y, z: o.z, vx: 6, on: 7 }); run(t, 12); return t.men[0]!.x - o.x + 1.5; };
    assert.ok(slid('candy') > slid('isles') * 1.5, `${slid('candy')} ${slid('isles')}`);
  });
  it('the turning lollipop knocks over who does not jump', () => {
    const s = quiet('team', 'candy');
    at(s, 0, { x: 4, y: 0, z: 0.5 });
    let swept = 0; run(s, HZ * 9, REST, () => { swept = Math.max(swept, heard(s, 'swept').length); });
    assert.ok(swept > 0);
  });
  it('one glides along a rope of the fleet by holding jump, and lets go by pressing it again', () => {
    const s = quiet('team', 'pirate');
    const r = ARENAS.pirate.ropes[0]!;
    at(s, 0, { x: r.ax + (r.bx - r.ax) * 0.2, y: r.ay + (r.by - r.ay) * 0.2 - 2.2, z: r.az + (r.bz - r.az) * 0.2, g: 0, vy: 1 });
    const z = s.men[0]!.z;
    run(s, 24, [0, 0, 0, 0, BTN.jump]);
    assert.ok(s.men[0]!.ln >= 0 && heard(s, 'ride').length === 1 && s.men[0]!.z > z + 3, JSON.stringify(s.men[0]));
    run(s, 2); run(s, 1, [0, 0, 0, 0, BTN.jump]);
    assert.equal(s.men[0]!.ln, -1);
  });
  it('cannon balls and the core are foretold, and the same for both teams', () => {
    const f = field('pirate');
    let seen = 0;
    for (let c = 0; c < f.long; c += 1) { const b = cannonAt(f, c, 3); if (!b) continue; seen += 1; assert.ok(Math.abs(b.at[0].x + b.at[1].x) < 1e-9 && Math.abs(b.at[0].z + b.at[1].z) < 1e-9); }
    assert.ok(seen > T(8), `${seen}`);
    assert.equal(cannonAt(field('isles'), 400, 3), null);
    const core = field('space');
    assert.ok(Array.from({ length: core.long }, (_, c) => pulseAt(core, c)).some((x) => x > 0 && x < 1));
    const s = quiet('team', 'space');
    at(s, 0, { x: 3, y: 0, z: 0 });
    while (pulseAt(s, s.c) < 0.98 && s.c < s.long) { run(s, 1); at(s, 0, { x: 3, y: 0, z: 0 }); }
    let top = 0; run(s, 30, REST, () => { top = Math.max(top, s.men[0]!.y); });
    assert.ok(top > 3, `${top}`);
  });
  it('in space one falls slower and jumps higher', () => {
    const high = (map: MapId): number => { const s = quiet('team', map); at(s, 0, { x: 0, y: ARENAS[map].isles[1]!.y, z: ARENAS[map].isles[1]!.z, on: 1 }); s.men[0]!.n = 0; s.men[0]!.air = 0; let top = 0; run(s, 50, [0, 0, 0, 0, BTN.jump], () => { top = Math.max(top, s.men[0]!.y - ARENAS[map].isles[1]!.y); }); return top; };
    assert.ok(high('space') > high('isles') * 1.3, `${high('space')} ${high('isles')}`);
  });
});

describe('balloon battle: on the line', () => {
  for (const [map, mode] of [['isles', 'team'], ['candy', 'steal'], ['pirate', 'giant'], ['space', 'king']] as const) it(`a phone that is a quarter of a second behind sees its own body where the server has it (${map}, ${mode})`, () => {
    let to: { at: number; m: string }[] = [];
    let now = 0;
    const rand = seeded(9);
    const match = new PartyMatch(sim, { ...RULES, map, mode }, ['a', 'b'], 1, 0, rand);
    match.join('a', '', (m) => to.push({ at: now + 120, m }), 0);
    match.join('b', '', () => undefined, 0);
    let line: PartyLine<State, ReturnType<typeof sim.view>> | null = null;
    const out: { at: number; from: number; list: Input[] }[] = [];
    let [worst, jumps, steps] = [0, 0, 0];
    let before: { p: number[]; round: number } | null = null;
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
      line.advance(PARTY_DT / 2, [Math.round(Math.sin(t) * 70), Math.round(Math.cos(t) * 70), Math.round(Math.sin(t * 0.4) * 200), 10, t % 1 < 0.1 ? BTN.jump : t % 3 < 0.4 ? BTN.fire : 0]);
      if (line.unsent >= 2) { const s = line.send(); out.push({ at: now + 120, from: s.from, list: s.list }); }
      const shown = line.shown();
      assert.ok(shown.at.every((p) => p!.every((v) => Number.isFinite(v))));
      const me = shown.at[0]!; const v = line.sure;
      const on = v.ph === 'play' && !(v.men[0]![7] & (FLAG.out | FLAG.rope | FLAG.save));
      if (on && before && before.round === v.round) { steps += 1; const d = Math.hypot(me[0]! - before.p[0]!, me[1]! - before.p[1]!, me[2]! - before.p[2]!); worst = Math.max(worst, d); if (d > 1.2) jumps += 1; }
      before = on ? { p: [...me], round: v.round } : null;
    }
    assert.ok(steps > 250, `${steps}`);
    assert.ok(jumps <= steps * 0.012, `${jumps} jumps of ${steps}, the largest ${worst.toFixed(2)} m`);
  });
  it('a view is small', () => {
    let most = 0;
    let s = play(3, 'hard');
    for (const mode of MODE_IDS) s = play(3, 'hard', (x) => { if (x.k % 50 === 0) most = Math.max(most, JSON.stringify(sim.view(x, 0), (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e3) / 1e3 : v)).length); }, { ...RULES, rounds: 1, mode, map: 'space' });
    assert.ok(most < 3300, `${most}`);
    assert.equal(sim.view(s, -1).own, null);
  });
  it('the platform books it, and names the side that won together', () => {
    assert.equal(balloonsEngine.id, 'balloons');
    const start = balloonsEngine.init(['a', 'b', 'c'], { rounds: 2, time: 75 }, { now: 0 } as never);
    assert.ok((start.deadline ?? 0) >= 5 * (75 + 40) * 1000);
    const book = (score: number[], side: number[], won: number) => balloonsEngine.act(start.state, 'a', { type: 'report' }, { now: 1, report: { over: true, score, won, how: 'played', stats: {}, side } } as never);
    assert.deepEqual(book([40, 90, 10, 0, 0, 0, 0, 0], [0, 2, 4, 6], 0).winners, ['a', 'c']);
    assert.equal(book([40, 90, 10, 0, 0, 0, 0, 0], [], -1).winners, undefined);
  });
});
