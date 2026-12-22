import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { rolesFor, vampireEngine, type Role, type State, type View } from '../engine/engine.ts';

const S = { seats: 0, roles: 'full', reveal: 'on', seconds: 60 };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
/** A table with given roles, at the start of the first night. */
function table(roles: Role[], settings: Record<string, string | number> = S) {
  const m = makeMatch(vampireEngine, ids(roles.length), settings, 4);
  const s = m.engine<State>();
  m.put({ ...s, seats: ids(roles.length), roles: Object.fromEntries(roles.map((r, i) => [`p${i}`, r])) });
  m.expire();
  return m;
}
const night = (m: ReturnType<typeof table>, moves: Record<string, string>) => { for (const [p, target] of Object.entries(moves)) assert.equal(m.act(p, { type: 'night', target }), null, p); };

describe('vampir köylü', () => {
  it('deals the right roles and never more vampires than the village can stand', () => {
    for (let n = 5; n <= 12; n += 1) {
      const r = rolesFor(n, true);
      assert.equal(r.length, n);
      const v = r.filter((x) => x === 'vampire').length;
      assert.ok(v >= 1 && v < n / 3);
    }
  });
  it('hides every role from everybody else', () => {
    const m = table(['vampire', 'vampire', 'seer', 'doctor', 'hunter', 'villager', 'villager', 'villager']);
    assert.deepEqual(m.view<View>('p0').known, { p0: 'vampire', p1: 'vampire' });
    assert.deepEqual(m.view<View>('p2').known, { p2: 'seer' });
    assert.deepEqual(m.view<View>(null).known, {});
    m.act('p0', { type: 'night', target: 'p5' });
    assert.deepEqual(m.view<View>('p1').pack, { p0: 'p5' });
    assert.deepEqual(m.view<View>('p5').pack, {});
    assert.equal(m.act('p1', { type: 'night', target: 'p0' }), 'illegal_move', 'vampires do not bite each other');
  });
  it('the doctor saves, the seer sees, and the doctor cannot guard the same person twice', () => {
    const m = table(['vampire', 'seer', 'doctor', 'villager', 'villager', 'villager']);
    night(m, { p0: 'p3', p1: 'p0', p2: 'p3', p3: 'p1', p4: 'p0', p5: 'p0' });
    let v = m.view<View>('p1');
    assert.equal(v.phase, 'dawn');
    assert.deepEqual(v.dead, {});
    assert.deepEqual(v.seen, { p0: true });
    assert.deepEqual(m.view<View>('p3').seen, {});
    m.expire();
    m.expire();
    assert.equal(m.view<View>('p0').phase, 'vote');
    for (const p of ids(6)) m.act(p, { type: 'vote', target: null });
    m.expire();
    assert.equal(m.act('p2', { type: 'night', target: 'p3' }), 'illegal_move');
    night(m, { p0: 'p3', p1: 'p2', p2: 'p2', p3: 'p1', p4: 'p0', p5: 'p0' });
    v = m.view<View>('p1');
    assert.deepEqual(v.dead, { p3: 'bite' });
    assert.equal(v.known.p3, 'villager', 'the dead show their role');
    assert.equal(m.act('p3', { type: 'say', say: 'villager' }), 'not_your_turn');
  });
  it('a vote sends the vampire away and the village wins', () => {
    const m = table(['vampire', 'seer', 'doctor', 'villager', 'villager']);
    night(m, { p0: 'p3', p1: 'p0', p2: 'p3', p3: 'p1', p4: 'p0' });
    m.expire();
    assert.equal(m.act('p1', { type: 'say', say: 'found', target: 'p0' }), null);
    assert.equal(m.act('p1', { type: 'say', say: 'found', target: 'p1' }), 'illegal_move');
    for (const p of ids(5)) m.act(p, { type: 'ready' });
    assert.equal(m.view<View>('p1').phase, 'vote');
    m.act('p0', { type: 'vote', target: 'p1' });
    for (const p of ['p1', 'p2', 'p3', 'p4']) m.act(p, { type: 'vote', target: 'p0' });
    assert.ok(m.done);
    assert.equal(m.view<View>(null).winner, 'village');
    assert.deepEqual(m.last.state.scores, { p0: 0, p1: 12, p2: 12, p3: 12, p4: 12 });
  });
  it('a tie sends nobody away; the hunter takes one along; the jester wins when voted out', () => {
    const m = table(['vampire', 'seer', 'doctor', 'hunter', 'villager', 'villager', 'jester', 'villager']);
    night(m, { p0: 'p3', p1: 'p5', p2: 'p2', p3: 'p1', p4: 'p0', p5: 'p0', p6: 'p0', p7: 'p0' });
    m.expire();
    assert.equal(m.view<View>('p3').phase, 'shot');
    assert.equal(m.act('p4', { type: 'shoot', target: 'p0' }), 'wrong_phase');
    assert.equal(m.act('p3', { type: 'shoot', target: 'p4' }), null);
    assert.deepEqual(m.view<View>('p0').dead, { p3: 'bite', p4: 'shot' });
    m.expire();
    for (const [p, target] of Object.entries({ p0: 'p6', p1: 'p0', p2: 'p6', p5: 'p0', p6: null, p7: null })) assert.equal(m.act(p, { type: 'vote', target }), null);
    const v = m.view<View>('p0');
    assert.equal(v.phase, 'verdict');
    assert.equal(v.log.at(-1)!.tie, true);
    assert.deepEqual(v.dead, { p3: 'bite', p4: 'shot' });
    const t = table(['vampire', 'seer', 'doctor', 'jester', 'villager', 'villager']);
    night(t, { p0: 'p4', p1: 'p5', p2: 'p4', p3: 'p1', p4: 'p0', p5: 'p0' });
    t.expire();
    t.expire();
    for (const p of ids(6)) t.act(p, { type: 'vote', target: p === 'p3' ? null : 'p3' });
    assert.equal(t.view<View>(null).winner, 'jester');
    assert.equal(t.last.state.scores.p3, 10);
  });
  it('computers fill the chairs, play whole matches and both sides win sometimes', () => {
    const wins: Record<string, number> = {};
    for (let seed = 1; seed <= 60; seed += 1) {
      const m = makeMatch(vampireEngine, ['a', 'b'], { ...S, seats: 6 + (seed % 5) }, seed);
      assert.equal(m.view<View>('a').seats.length, 6 + (seed % 5));
      let guard = 0;
      while (!m.done && guard < 400) {
        let moved = false;
        for (const p of ['a', 'b']) { if (m.done) break; const x = vampireEngine.bot!(m.view(p), p, 'medium', m.rand); if (x) { assert.equal(m.act(p, x), null); moved = true; } }
        if (!moved) m.expire();
        guard += 1;
      }
      assert.ok(m.done);
      const w = m.view<View>(null).winner!;
      wins[w] = (wins[w] ?? 0) + 1;
    }
    assert.ok(wins.village! >= 12 && wins.vampires! >= 12, JSON.stringify(wins));
  });
  it('people alone play it too, and a table that falls asleep ends', () => {
    const p = ids(9);
    playOut(vampireEngine, makeMatch(vampireEngine, p, S, 7), p, ['easy', 'medium', 'hard']);
    const m = makeMatch(vampireEngine, p, { ...S, reveal: 'off' }, 2);
    let n = 0;
    while (!m.done && n < 80) { m.expire(); n += 1; }
    assert.ok(m.done);
  });
  it('goes on when somebody leaves', () => {
    const m = table(['vampire', 'seer', 'doctor', 'villager', 'villager', 'villager']);
    m.leave('p3');
    assert.equal(m.view<View>('p1').dead.p3, 'left');
    assert.ok(!m.done);
    m.leave('p0');
    assert.equal(m.view<View>('p1').winner, 'village');
  });
});
