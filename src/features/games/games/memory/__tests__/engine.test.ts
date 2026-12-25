import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { memoryView } from '../../../engine/mappers.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { memoryEngine, type View } from '../engine/engine.ts';
import { MEMORY_DIFFICULTIES, MEMORY_MISMATCH_MS, boardSize } from '../rules.ts';

const start = (players = ['a', 'b', 'c'], settings = {}, seed = 3) => makeMatch(memoryEngine, players, { difficulty: 'easy', seconds: 20, ...settings }, seed);
type Match = ReturnType<typeof start>;
const deck = (m: Match) => m.engine<{ deck: number[]; owners: (string | null)[] }>();
const flip = (m: Match, index: unknown, who = memoryView(m.view(null)).current!) => m.act(who, { type: 'flip', index });
/** Two cards that belong together / that do not. */
const pair = (m: Match): [number, number] => { const { deck: d, owners } = deck(m); const x = owners.indexOf(null); return [x, d.lastIndexOf(d[x]!)]; };
const miss = (m: Match): [number, number] => { const { deck: d, owners } = deck(m); const x = owners.indexOf(null); return [x, d.findIndex((s, i) => owners[i] === null && s !== d[x])]; };

describe('hafıza', () => {
  it('lays every pair once, and tells nobody what lies face down', () => {
    for (const difficulty of MEMORY_DIFFICULTIES) {
      const m = start(['a', 'b'], { difficulty });
      const { cols, rows, pairs } = boardSize(difficulty);
      const v = memoryView(m.view('a'));
      assert.deepEqual([v.cols, v.rows, v.left, v.cards.length], [cols, rows, pairs, pairs * 2]);
      assert.deepEqual([...deck(m).deck].sort((x, y) => x - y), Array.from({ length: pairs * 2 }, (_, i) => Math.floor(i / 2)));
      assert.ok(v.cards.every((c) => c.state === 'down' && c.symbol === null));
      assert.ok(!JSON.stringify(m.view('a')).includes('deck'));
    }
  });

  it('a pair scores and plays on; a miss stays open for a moment and passes the turn', () => {
    const m = start();
    const [x, y, z] = m.view<View>(null).order;
    const [p, q] = pair(m);
    assert.equal(flip(m, p, y), 'not_your_turn');
    for (const bad of [-1, 12, 1.5, '0', null]) assert.equal(flip(m, bad), 'invalid_action');
    assert.equal(flip(m, p), null);
    assert.equal(flip(m, p), 'card_taken');
    assert.equal(memoryView(m.view(z!)).cards[p]!.symbol, deck(m).deck[p]);
    assert.equal(flip(m, q), null);
    assert.deepEqual([m.view<View>(null).current, m.last.state.scores[x!], m.view<View>(null).pairs[x!], m.view<View>(null).cards[q]!.owner], [x, 100, 1, x]);
    assert.equal(flip(m, p), 'card_taken');
    const [r, s] = miss(m);
    flip(m, r);
    flip(m, s);
    assert.equal(m.last.phase, 'mismatch');
    assert.equal(flip(m, r), 'wrong_phase');
    assert.deepEqual([memoryView(m.view(null)).cards[r]!.state, memoryView(m.view(null)).cards[s]!.state], ['up', 'up']);
    m.wait(MEMORY_MISMATCH_MS + 1);
    m.tick();
    const v = memoryView(m.view(null));
    assert.deepEqual([m.last.phase, v.current, v.moves[x!], v.cards[r]!.symbol], ['pick', y, 2, null]);
  });

  it('alone: the fewer misses, the bigger the bonus; the computer does not play for somebody alone', () => {
    const m = start(['a'], {});
    assert.equal(memoryEngine.bot!(m.view('a'), 'a', 'hard', m.rand), null);
    const [r, s] = miss(m);
    flip(m, r);
    flip(m, s);
    m.expire();
    while (!m.done) { const [p, q] = pair(m); flip(m, p); flip(m, q); }
    assert.equal(m.last.state.scores.a, 600 + 300 - 10);
  });

  it('time out passes the turn, two empty rounds end it; who leaves is skipped', () => {
    const m = start(['a', 'b']);
    let n = 0;
    while (!m.done) { m.expire(); n += 1; }
    assert.equal(n, 4);
    const k = start();
    const [x, y, z] = k.view<View>(null).order;
    flip(k, 0);
    k.leave(x!);
    assert.deepEqual([k.view<View>(null).current, memoryView(k.view(null)).cards[0]!.state], [y, 'down']);
    k.leave(z!);
    k.expire();
    assert.equal(k.view<View>(null).current, y);
  });

  it('computers clear every board and use what they have just seen', () => {
    for (const difficulty of MEMORY_DIFFICULTIES) {
      const m = start(['a', 'b'], { difficulty });
      playOut(memoryEngine, m, ['a', 'b'], ['medium', 'easy']);
      assert.equal(m.view<View>(null).left, 0);
      assert.equal(m.last.state.scores.a! + m.last.state.scores.b!, boardSize(difficulty).pairs * 100);
    }
  });
});
