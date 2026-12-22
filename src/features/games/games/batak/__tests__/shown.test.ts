import assert from 'node:assert/strict';
import { it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { batakEngine, isCpu, type View } from '../engine/engine.ts';
import { apply, fromView } from '../view/shown.ts';

it('playing the events one by one always ends at the table the referee sends', () => {
  const m = makeMatch(batakEngine, ['a', 'b'], { rounds: 3, trump: 'choose', sides: 'single', seconds: 20 }, 8);
  let v = m.view('a') as View;
  let shown = fromView(v);
  let seq = v.seq;
  for (let i = 0; i < 700 && !m.done; i += 1) {
    if (v.phase !== 'break' && isCpu(v.turn)) m.expire();
    else {
      const actor = v.phase === 'break' ? v.players.find((p) => !v.ready.includes(p))! : v.turn;
      m.act(actor, batakEngine.bot!(m.view(actor), actor, 'easy', Math.random)!);
    }
    v = m.view('a') as View;
    for (const e of v.log.filter((x) => x.seq > seq)) shown = apply(shown, e, v.fixed);
    seq = v.seq;
    assert.deepEqual(shown, fromView(v));
  }
  assert.ok(m.done);
});
