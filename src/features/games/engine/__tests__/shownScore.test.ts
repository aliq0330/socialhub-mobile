import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyAction, newGame } from '../../games/okey/engine/game.ts';
import { okeyEngine, type State } from '../../games/okey/engine/engine.ts';
import { makeConfig } from '../../games/okey/engine/config.ts';
import { isWild } from '../../games/okey/engine/tiles.ts';
import { shownScore } from '../shownScore.ts';

test('101: whoever finishes alone reads -101 on the result page, as on the score card', () => {
  const game = newGame(makeConfig('e101', { hands: 1 }), () => 0.3, 0);
  const hs = game.hand;
  hs.opened = [true, true, false, false];
  hs.hands[0] = [hs.hands[0]!.find((id) => !isWild(id, hs.okey))!];
  const last = hs.hands[0]![0]!;
  const ctx = { now: 0, rand: () => 0.5 } as Parameters<typeof okeyEngine.act>[3];
  const first = okeyEngine.init(['me', 'you', 'she', 'he'], { mode: 'e101', sides: 'single', hands: 1 }, ctx).state as State;
  const done = okeyEngine.act({ ...first, game }, 'me', { type: 'move', move: { t: 'discard', tile: last } }, ctx);
  const s = done.state as State;
  assert.equal(s.game.scores[0], -101);
  // the referee ranks by the largest number ...
  assert.equal(done.scores.me, 101);
  // ... and people read what stands on the score card, every one of them
  s.seats.forEach((id, i) => assert.equal(shownScore('okey', done.scores[id]!, { mode: 'e101' }), s.game.scores[i]));
  assert.equal(applyAction(s.game, 0, { t: 'draw', from: 'pile' }).ok, false);
});

test('classic Okey and every other game are shown as they are, 51 as its points, and an unknown Okey not at all', () => {
  assert.equal(shownScore('okey', 2, { mode: 'classic' }), 2);
  assert.equal(shownScore('chess', -3), -3);
  assert.equal(shownScore('rummy51', -35), 35);
  assert.ok(Object.is(shownScore('rummy51', 0), 0));
  assert.equal(shownScore('okey', 101), null);
});
