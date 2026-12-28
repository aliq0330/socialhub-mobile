import assert from 'node:assert/strict';
import { it } from 'node:test';

import { claimVoice, onVoiceTurn, voiceTurn } from '../../live/turn.ts';

it('the innermost place has the voice, and the group gets it back by itself', () => {
  const seen: (string | null)[] = [];
  const stop = onVoiceTurn(() => seen.push(voiceTurn()));
  assert.equal(voiceTurn(), null);
  const crew = claimVoice('crew');
  const room = claimVoice('room');
  const table = claimVoice('game');
  assert.equal(voiceTurn(), 'game');
  table();
  table();
  assert.equal(voiceTurn(), 'room');
  room();
  assert.equal(voiceTurn(), 'crew');
  // one place closes only after the next has opened
  const [a, b] = [claimVoice('game'), claimVoice('game')];
  a();
  assert.equal(voiceTurn(), 'game');
  b();
  crew();
  assert.equal(voiceTurn(), null);
  assert.deepEqual(seen.slice(0, 5), ['crew', 'room', 'game', 'room', 'crew']);
  stop();
});
