import assert from 'node:assert/strict';
import { it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { pistiEngine, sideOf, type View } from '../engine/engine.ts';
import { fromView, land, sweep } from '../view/shown.ts';

it('playing the events one by one always ends at the table the referee sends', () => {
  const m = makeMatch(pistiEngine, ['a', 'b', 'c'], { target: 51, sides: 'single', seconds: 20 }, 5);
  let v = m.view('a') as View;
  let shown = fromView(v);
  let seq = v.seq;
  for (let i = 0; i < 500 && !m.done; i += 1) {
    const actor = v.phase === 'break' ? v.players.find((p) => !v.ready.includes(p))! : v.turn;
    m.act(actor, pistiEngine.bot!(m.view(actor), actor, 'easy', Math.random)!);
    v = m.view('a') as View;
    for (const e of v.log.filter((x) => x.seq > seq)) shown = sweep(land(shown, e), e, sideOf(v, e.by));
    seq = v.seq;
    const want = fromView(v);
    assert.deepEqual(shown.pile.map((x) => x.card), want.pile.map((x) => x.card));
    assert.deepEqual([shown.piles, shown.hits], [want.piles, want.hits]);
  }
  assert.ok(m.done);
});
