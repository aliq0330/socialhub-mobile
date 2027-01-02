import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PartyMatch } from '../../../kit/arena/party.ts';
import { readResult } from '../../../kit/arena/referee.ts';
import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { seeded } from '../../../referee/__tests__/support.ts';
import { swing } from '../engine/clock.ts';
import { COLS, EYRIE, LEDGE, NEST, TILES, farStart, groundAt, isLanding, levelAt, nestMid, startOf, tileX, tileZ } from '../engine/course.ts';
import { HOLD, MOST_GOLD } from '../engine/kraken.ts';
import { MAP_IDS, mapOf, rowsOf, type MapId } from '../engine/maps.ts';
import { SUN } from '../engine/temple.ts';
import { BTN, FLAG, GLASS, HZ, TIME, dragonSim as sim, type State } from '../engine/sim.ts';

const idle: Input = [0, 0, 0];
const all = (s: State, i: Input = idle): Input[] => s.men.map(() => i);
const NEW: readonly MapId[] = ['kraken', 'clock', 'temple'];
function play(map: MapId, seed: number, level: BotLevel, each?: (s: State) => void, more: Record<string, string | number> = {}): State {
  const s = sim.create({ minutes: 3, map, ...more }, 8, seed);
  const rand = seeded(seed);
  const memory = s.men.map(() => ({}));
  for (let k = 0; k < HZ * 400 && !sim.over(s); k += 1) { sim.step(s, s.men.map((_, i) => sim.bot(s, i, level, memory[i]!, rand))); each?.(s); }
  return s;
}
function ready(map: MapId, seats = 4): State {
  const s = sim.create({ map }, seats, 3);
  for (let i = 0; i < TIME.intro; i += 1) sim.step(s, all(s));
  assert.equal(s.ph, 'play');
  s.drakes[0]!.t = 1e6;
  return s;
}
const put = (s: State, seat: number, x: number, z: number, g: number): void => { Object.assign(s.men[seat]!, { x, z, y: levelAt(z, s.rows, s.map), g, off: 0, safe: 0, vx: 0, vz: 0, vy: 0, m: 0 }); };
const heard = (s: State, kind: string) => s.ev.some((e) => e[0] === s.k && e[1] === kind);

describe('passages: which one is played', () => {
  it('a chosen one is played, a surprise is the same for everybody in the match, and every one comes', () => {
    for (const m of MAP_IDS) assert.equal(mapOf({ map: m, match: 'x' }), m);
    assert.equal(mapOf({}), 'dragon', 'rooms from before the choice');
    const drawn = Array.from({ length: 200 }, (_, i) => mapOf({ map: 'surprise', match: `match-${i}` }));
    assert.deepEqual(drawn, Array.from({ length: 200 }, (_, i) => mapOf({ map: 'surprise', match: `match-${i}` })));
    for (const m of MAP_IDS) assert.ok(drawn.filter((d) => d === m).length > 25, m);
  });
  it('the way fits the passage: short, usual and long', () => {
    for (const m of MAP_IDS) { const [a, b, c] = [10, 12, 15].map((rows) => rowsOf({ rows }, m)) as [number, number, number]; assert.ok(a < b && b < c, m); }
    for (const rows of [10, 12, 15]) assert.equal(rowsOf({ rows }, 'temple') % 2, 1, 'a middle row');
  });
  it('ledge, tiles and far island lie where they should', () => {
    for (const map of NEW) for (const want of [10, 12, 15]) {
      const rows = rowsOf({ rows: want }, map);
      for (let n = 0; n < rows * COLS; n += 1) assert.equal(groundAt(tileX(n), tileZ(n), rows, undefined, map), TILES + n, `${map} ${n}`);
      for (let i = 0; i < 8; i += 1) assert.equal(groundAt(...startOf(i, 8), rows, undefined, map), LEDGE);
      if (map === 'temple') for (let i = 0; i < 4; i += 1) assert.equal(groundAt(...farStart(i, 4, rows), rows, undefined, map), EYRIE);
    }
  });
});

describe('passages: whole matches', () => {
  for (const map of NEW) it(`${map}: ends in time, plays the same again, and something is brought home at every level`, () => {
    const one = play(map, 5, 'medium', (s) => { for (const p of s.men) assert.ok(Number.isFinite(p.x + p.y + p.z) && p.r >= -3.15 && p.r <= 3.15); });
    assert.ok(one.k <= 3 * 60 * HZ + TIME.intro + 1);
    assert.deepEqual(play(map, 5, 'medium'), one);
    const r = sim.result(one);
    assert.ok(readResult({ over: true, how: 'played', ...r }, 8, 99_999));
    for (const level of ['easy', 'hard'] as const) assert.ok(play(map, 7, level).men.reduce((a, p) => a + p.won, 0) > 0, level);
  });
  it('only the temple has sides, and a side wins together', () => {
    for (const map of MAP_IDS) { const s = sim.create({ map }, 8, 1); assert.deepEqual(s.men.map((_, i) => sim.sideOf!(s, i)), map === 'temple' ? [0, 1, 0, 1, 0, 1, 0, 1] : Array.from({ length: 8 }, () => -1)); }
    const s = ready('temple', 8);
    s.team = [2, 1];
    const r = sim.result(s) as { side?: number[]; sides?: number[]; score: number[] };
    assert.deepEqual(r.side, [0, 2, 4, 6]);
    assert.ok(Math.min(...r.side!.map((i) => r.score[i]!)) > Math.max(...[1, 3, 5, 7].map((i) => r.score[i]!)));
    s.team = [1, 1];
    assert.deepEqual((sim.result(s) as { side?: number[] }).side, []);
  });
  it('who leaves the temple last of a side gives it to the others; elsewhere the others play on', () => {
    for (const map of ['temple', 'kraken'] as const) {
      const m = new PartyMatch(sim, { minutes: 3, map, company: 4 }, ['a', 'b', 'c'], 3, 0, seeded(2));
      for (const id of ['a', 'b', 'c']) m.join(id, '', () => {}, 0);
      for (let i = 0; i < 600; i += 1) m.tick(i * 16);
      m.leave(1); // the only person of side 1
      for (let i = 600; i < 700; i += 1) m.tick(i * 16);
      assert.equal(m.result !== null, map === 'temple', map);
      if (m.result) assert.deepEqual([...m.result.side!].sort(), [0, 2]);
    }
  });
});

describe('Kraken Koyu', () => {
  it('a plank holds once, cracks at the second step, and floats up again', () => {
    const s = ready('kraken');
    put(s, 0, tileX(1), tileZ(1), TILES + 1); s.men[0]!.g = LEDGE;
    sim.step(s, all(s));
    assert.equal(s.glass[1], GLASS.proven);
    sim.step(s, all(s));
    assert.equal(s.glass[1], GLASS.proven, 'standing on it is one step');
    put(s, 1, tileX(1) + 0.9, tileZ(1), LEDGE);
    sim.step(s, all(s));
    assert.equal(s.glass[1], GLASS.cracking);
    for (let i = 0; i < HOLD.crack + 1; i += 1) sim.step(s, all(s));
    assert.equal(s.glass[1], GLASS.gone);
    for (let i = 0; i < HOLD.back + 2; i += 1) sim.step(s, all(s));
    assert.equal(s.glass[1], GLASS.whole);
  });
  it('gold is taken one by one, at most three, and counts only in the boat', () => {
    const s = ready('kraken');
    put(s, 0, 1.7, nestMid(s.rows), EYRIE);
    for (let i = 0; i < HOLD.grab * 5; i += 1) sim.step(s, all(s));
    assert.deepEqual([s.men[0]!.load, s.men[0]!.won], [MOST_GOLD, 0]);
    assert.equal(Math.floor(sim.view(s, 1).men[0]!.f / FLAG.load), MOST_GOLD, 'everybody sees it in the arms');
    put(s, 0, 0, 1.5, LEDGE);
    sim.step(s, all(s));
    assert.deepEqual([s.men[0]!.load, s.men[0]!.won], [0, MOST_GOLD]);
    assert.ok(heard(s, 'bank'));
  });
  it('a push takes a piece; who falls loses all of it', () => {
    const s = ready('kraken');
    put(s, 0, 0, 3, LEDGE); put(s, 1, 0, 2.1, LEDGE); put(s, 2, 3, 3, LEDGE); put(s, 3, -3, 3, LEDGE);
    s.men[1]!.load = 2; s.men[0]!.r = Math.PI;
    // the boat would take it at once: the two stand on the ship
    for (const [i, z] of [[0, nestMid(s.rows) - 2.4], [1, nestMid(s.rows) - 3.3]] as const) put(s, i, 0, z, EYRIE);
    for (let i = 0; i < 8; i += 1) sim.step(s, s.men.map((_, k) => (k === 0 && i === 0 ? [0, 0, BTN.push] : idle)));
    assert.equal(s.men[0]!.load, 1); assert.equal(s.men[1]!.load, 1); assert.equal(s.men[0]!.deeds, 1);
    put(s, 1, 30, -10, TILES); s.men[1]!.y = -3;
    for (let i = 0; i < 60; i += 1) sim.step(s, all(s));
    assert.equal(s.men[1]!.load, 0);
  });
});

describe('Saat Kulesi', () => {
  it('the gap of a row moves on, is announced, and there is always a way', () => {
    const s = ready('clock');
    const first = [...s.fake];
    let warned = 0;
    for (let i = 0; i < HZ * 30; i += 1) {
      const before = [...s.glass];
      sim.step(s, all(s));
      for (let n = 0; n < s.glass.length; n += 1) if (before[n] !== GLASS.gone && s.glass[n] === GLASS.gone) { assert.equal(before[n], GLASS.cracking, 'no gear leaves without a word'); warned += 1; }
      for (let r = 0; r < s.rows; r += 1) assert.ok([0, 1, 2].filter((c) => s.glass[r * COLS + c] !== GLASS.gone).length >= 2);
    }
    assert.ok(warned > 10); assert.notDeepEqual(s.fake, first);
  });
  it('a landing is kept, a bell counts, and the next climb begins at the bottom', () => {
    const s = ready('clock');
    const row = Array.from({ length: s.rows }, (_, r) => r).find((r) => isLanding('clock', r))!;
    put(s, 0, 0, tileZ(row * COLS), TILES + row * COLS + 1);
    sim.step(s, all(s));
    assert.equal(s.men[0]!.home, row + 1);
    s.men[0]!.x = 40;
    for (let i = 0; i < TIME.back * 3; i += 1) sim.step(s, all(s));
    assert.ok(Math.abs(s.men[0]!.z - tileZ(row * COLS)) < 1, 'back on the landing');
    put(s, 0, 1.6, nestMid(s.rows), EYRIE);
    sim.step(s, all(s));
    assert.equal(s.men[0]!.won, 1);
    for (let i = 0; i < HZ * 4; i += 1) sim.step(s, all(s));
    assert.deepEqual([s.men[0]!.won, s.men[0]!.g, s.men[0]!.home], [1, LEDGE, 0]);
  });
  it('a pendulum strikes who stands in its way, and both the server and the picture know where it is', () => {
    const s = ready('clock');
    let struck = false;
    for (let i = 0; i < HZ * 12 && !struck; i += 1) { put(s, 0, swing(s.k + 1, 2)[0], tileZ(2 * COLS), TILES + 2 * COLS + 1); s.men[0]!.y += 0.3; sim.step(s, all(s)); struck = heard(s, 'clang'); }
    assert.ok(struck);
  });
});

describe('Yılan Tapınağı', () => {
  it('both sides have the same way; the false stones show at first and are secret afterwards', () => {
    const s = sim.create({ map: 'temple' }, 8, 3);
    for (let r = 0; r < s.rows; r += 1) { const c = s.fake[r]!; assert.equal(s.fake[s.rows - 1 - r], c < 0 ? -1 : 2 - c); }
    assert.equal(s.fake[(s.rows - 1) / 2], -1, 'the middle holds');
    assert.ok(sim.view(s, 0).glass.includes(String(GLASS.shown)));
    for (let i = 0; i < TIME.intro + 2; i += 1) sim.step(s, all(s));
    const v = JSON.stringify(sim.view(s, 0));
    assert.ok(!sim.view(s, 0).glass.includes(String(GLASS.shown)) && !v.includes('fake') && !v.includes('shown'));
    const other = s.fake.map((c) => (c < 0 ? -1 : (c + 1) % 3));
    s.fake = other;
    assert.equal(JSON.stringify(sim.view(s, 0)), v, 'no phone is told which stone is false');
  });
  it('the sun is taken in the middle, thrown to a teammate and counts on the own altar only', () => {
    const s = ready('temple');
    for (let i = 0; i <= SUN.wait; i += 1) sim.step(s, all(s));
    assert.equal(s.sun.wait, 0);
    put(s, 0, 0, s.sun.z + 0.4, TILES + ((s.rows - 1) / 2) * COLS + 1);
    sim.step(s, all(s));
    assert.equal(s.sun.by, 0);
    put(s, 0, 0, 4.6, LEDGE); s.men[0]!.z = 1.2; put(s, 2, 2.8, 1.2, LEDGE); s.men[0]!.r = Math.PI / 2;
    s.men[0]!.cp = 0;
    for (let i = 0; i < 30 && s.sun.by !== 2; i += 1) sim.step(s, s.men.map((_, k) => (k === 0 && i === 0 ? [0, 0, BTN.push] : idle)));
    assert.equal(s.sun.by, 2); assert.equal(s.men[0]!.deeds, 1);
    put(s, 2, 1.7, nestMid(s.rows), EYRIE);
    sim.step(s, all(s));
    assert.deepEqual(s.team, [0, 0], 'not on the altar of the others');
    put(s, 2, 1.7, NEST.eggZ, LEDGE);
    sim.step(s, all(s));
    assert.deepEqual(s.team, [1, 0]); assert.equal(s.men[2]!.won, 1); assert.ok(heard(s, 'goal')); assert.ok(s.sun.wait > 0);
  });
  it('nobody pushes their own side', () => {
    const s = ready('temple');
    put(s, 0, 0, 3, LEDGE); put(s, 2, 0, 2.1, LEDGE); s.men[0]!.r = Math.PI;
    for (let i = 0; i < 6; i += 1) sim.step(s, s.men.map((_, k) => (k === 0 && i === 0 ? [0, 0, BTN.push] : idle)));
    assert.equal(s.men[2]!.stun, 0);
  });
});

describe('passages: on a phone', () => {
  for (const map of NEW) it(`${map}: moves its own body exactly as the server does, and the picture stays small`, () => {
    const s = ready(map);
    if (map === 'temple') s.fake = s.fake.map(() => -1);
    let most = 0;
    for (let i = 0; i < 200; i += 1) {
      const v = JSON.parse(JSON.stringify(sim.view(s, 0))) as ReturnType<typeof sim.view>;
      most = Math.max(most, JSON.stringify(v).length);
      const input: Input = [i % 40 < 20 ? 10 : -10, -100, i % 9 === 0 ? BTN.jump : 0];
      const turned = s.spin;
      sim.predict(v, input);
      sim.step(s, s.men.map((_, k) => (k === 0 ? input : idle)));
      const p = s.men[0]!;
      if (p.out > 0 || p.stun > 0 || turned !== s.spin) break;
      assert.ok(Math.abs(v.own!.x - p.x) < 1e-9 && Math.abs(v.own!.z - p.z) < 1e-9 && Math.abs(v.own!.y - p.y) < 1e-9 && v.own!.g === p.g, `${map} step ${i}`);
    }
    assert.ok(most < 2300, `${most}`);
  });
});
