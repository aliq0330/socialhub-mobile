import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MOST_STEPS, enterPlace, forgetSteps, lastSteps, noteStep, whereNow } from '../trail.ts';

describe('the last steps', () => {
  it('keeps the newest few, without the same one twice in a row', () => {
    forgetSteps();
    noteStep('page', '/games', undefined, 1);
    noteStep('page', '/games', undefined, 2);
    assert.deepEqual(lastSteps(), [{ at: 1, kind: 'page', text: '/games' }]);
    for (let i = 0; i < 40; i += 1) noteStep('page', `/p${i}`, 'ludo', i);
    assert.equal(lastSteps().length, MOST_STEPS);
    assert.equal(lastSteps().at(-1)?.text, '/p39');
    noteStep('error', 'x'.repeat(900));
    assert.equal(lastSteps().at(-1)?.text?.length, 160);
    forgetSteps();
  });
  it('knows the game or the venue on top', () => {
    const leaveRoom = enterPlace({ kind: 'venue', id: 'cafe' }, 1);
    const leaveGame = enterPlace({ kind: 'game', id: 'ludo' }, 2);
    assert.equal(whereNow()?.where.id, 'ludo');
    leaveGame(); leaveGame();
    assert.equal(whereNow()?.where.id, 'cafe');
    leaveRoom();
    assert.equal(whereNow(), null);
  });
});
