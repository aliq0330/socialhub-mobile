import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { BALLS, COUNT_MS, hoopsEngine, spotOf, swings, worth, type State } from '../engine/engine.ts';
import { GREEN, SPOTS, fly, launch, lead, ringX, step } from '../engine/physics.ts';

const S = { racks: 3, seconds: 20, aid: 'normal', moving: 'off' };
const good = (t: number) => ({ side: 0, power: 500, t });

describe('hoops: the ball', () => {
  it('a throw that is just right falls in from every spot without touching anything', () => { for (const s of SPOTS) assert.deepEqual([fly(s, good(0), false, 'pro').in, fly(s, good(0), false, 'pro').clean], [true, true], s.id); });
  it('too short, too long and too far aside miss; help forgives more', () => {
    for (const s of SPOTS) for (const w of [{ side: 0, power: 100 }, { side: 0, power: 1000 }, { side: 700, power: 500 }]) assert.ok(!fly(s, { ...w, t: 0 }, false, 'pro').in, `${s.id} ${w.side} ${w.power}`);
    const count = (aid: 'easy' | 'normal' | 'pro') => { let n = 0; for (const s of SPOTS) for (let p = 300; p <= 700; p += 10) if (fly(s, { side: 0, power: p, t: 0 }, false, aid).in) n += 1; return n; };
    const [e, n, p] = [count('easy'), count('normal'), count('pro')];
    assert.ok(e > n && n > p && p > 30, `${e} ${n} ${p}`);
  });
  it('the green part of the meter tells the truth', () => {
    for (const s of SPOTS) for (const aid of ['easy', 'normal', 'pro'] as const) for (const k of [-0.85, -0.4, 0.4, 0.85]) assert.ok(fly(s, { side: 0, power: Math.round(500 + GREEN[aid] * k), t: 0 }, false, aid).in, `${s.id} ${aid} ${k}`);
  });
  it('ring and glass can still help a ball in', () => {
    let bank = 0;
    for (const s of SPOTS) for (let p = 400; p <= 760; p += 5) for (const side of [-40, 0, 40]) { const r = fly(s, { side, power: p, t: 0 }, false, 'pro'); if (r.in && !r.clean) bank += 1; }
    assert.ok(bank > 20, String(bank));
  });
  it('a swinging ring has to be met', () => {
    let met = 0;
    let not = 0;
    for (const s of SPOTS) for (let t = 0; t < 4400; t += 350) { if (fly(s, { ...lead(s, t, true), t }, true, 'pro').in) met += 1; if (fly(s, { side: 0, power: 500, t }, true, 'pro').in) not += 1; }
    assert.ok(met > 80, String(met));
    assert.ok(not < 40, String(not));
    assert.ok(Math.abs(ringX(true, 1.1) - 0.5) < 1e-3 && ringX(false, 1.05) === 0);
  });
  it('never falls through the floor or stays for ever', () => {
    for (let i = 0; i < 300; i += 1) { const w = { side: ((i * 97) % 2001) - 1000, power: (i * 131) % 1001, t: i * 40 }; const f = launch(SPOTS[i % 7]!, w, 'pro', i % 2 === 0); let n = 0; while (step(f, w, i % 2 === 0)) { n += 1; assert.ok(f.y >= 0.119 && Number.isFinite(f.x + f.z)); } assert.ok(n < 1200); }
  });
});

describe('hoops: rules', () => {
  const start = (players = ['a', 'b'], settings: Record<string, string | number> = S) => { const m = makeMatch(hoopsEngine, players, settings, 3); m.wait(COUNT_MS); return m; };
  it('points: basket 2, clean 3, gold twice, fire one more', () => assert.deepEqual([worth(true, false, false, false), worth(true, true, false, false), worth(true, true, true, false), worth(true, false, true, true), worth(false, false, true, true)], [2, 3, 6, 5, 0]));
  it('nobody throws before the whistle, too quickly or into the future', () => {
    const m = makeMatch(hoopsEngine, ['a', 'b'], S, 3);
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [good(0)] }), 'too_fast');
    m.wait(COUNT_MS + 1000);
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [good(0), good(200)] }), 'too_fast');
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [good(4000)] }), 'too_fast');
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [] }), 'invalid_action');
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [{ side: 5000, power: 500, t: 0 }] }), 'invalid_action');
    assert.equal(m.engine<State>().shots.a!.length, 0);
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [good(0), good(900)] }), null);
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [good(0), good(900)] }), 'duplicate');
  });
  it('three in a row set the ball on fire, a miss puts it out; the last ball is gold', () => {
    const m = start();
    m.wait(9000);
    assert.equal(m.act('a', { type: 'shoot', from: 0, throws: [0, 1000, 2000, 3000, 4000].map(good) }), null);
    assert.deepEqual(m.engine<State>().shots.a!.map((x) => x.points), [3, 3, 3, 4, 7]);
    assert.equal(m.last.state.scores.a, 20);
    m.act('b', { type: 'shoot', from: 0, throws: [good(0), { side: 900, power: 500, t: 900 }] });
    assert.equal(m.engine<State>().row.b, 0);
    assert.equal(m.act('a', { type: 'shoot', from: BALLS, throws: [good(8000)] }), 'wrong_phase');
  });
  it('the next rack comes when everybody has thrown or time is up', () => {
    const m = start();
    m.wait(9000);
    for (const p of ['a', 'b']) m.act(p, { type: 'shoot', from: 0, throws: [0, 1000, 2000, 3000, 4000].map(good) });
    assert.equal(m.engine<State>().phase, 'card');
    m.expire();
    assert.equal(m.engine<State>().index, 1);
    m.expire();
    assert.deepEqual(m.engine<State>().card.a, [20, 0]);
    m.expire(); m.expire();
    assert.ok(m.done);
  });
  it('the ring swings in the last two racks, always or never', () => {
    assert.deepEqual([0, 1, 2, 3, 4].map((index) => swings({ moving: 'late', racks: 5, index })), [false, false, false, true, true]);
    assert.ok(swings({ moving: 'always', racks: 3, index: 0 }) && !swings({ moving: 'off', racks: 3, index: 2 }));
    assert.equal(new Set([0, 1, 2, 3, 4, 5, 6].map((index) => spotOf({ racks: 7, index }).id)).size, 7);
  });
  it('someone leaves: the others go on, the last one wins', () => { const m = start(['a', 'b', 'c']); m.leave('a'); assert.ok(!m.done); m.leave('b'); assert.ok(m.done && m.last.state.scores.c! > 0); });
  it('stronger computers score more, also at a swinging ring', () => {
    const total = { easy: 0, medium: 0, hard: 0 };
    for (let seed = 1; seed <= 12; seed += 1) {
      const m = makeMatch(hoopsEngine, ['e', 'm', 'h'], { ...S, racks: 5, moving: 'late' }, seed);
      for (let i = 0; i < 400 && !m.done; i += 1) {
        for (const [p, level] of [['e', 'easy'], ['m', 'medium'], ['h', 'hard']] as const) { const a = hoopsEngine.bot!(m.view(p), p, level, m.rand); if (a) assert.ok([null, 'too_fast', 'wrong_phase'].includes(m.act(p, a))); if (m.done) break; }
        if (!m.done && m.engine<State>().phase === 'card') m.expire(); else if (!m.done) m.wait(1000);
      }
      assert.ok(m.done);
      const s = m.last.state.scores;
      total.easy += s.e!; total.medium += s.m!; total.hard += s.h!;
    }
    if (process.env.SHOW) console.log(total);
    assert.ok(total.hard > total.medium && total.medium > total.easy && total.easy > 60, JSON.stringify(total));
  });
});
