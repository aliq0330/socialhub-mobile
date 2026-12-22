import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readWorn, sameWorn, skinItemId, skinValue, wornOf } from '../worn.ts';

describe('worn looks', () => {
  it('goes from item to value and back', () => {
    assert.equal(skinValue('word_chain', 'board', skinItemId('word_chain', 'board', 'space')), 'space');
    assert.equal(skinValue('chess', 'board', 'global_title_first_steps'), null);
    assert.deepEqual(wornOf('chess', { board: 'chess_board_royal', odd: 'something' }), { board: 'royal' });
  });
  it('compares by content', () => {
    assert.ok(sameWorn({ a: '1', b: '2' }, { b: '2', a: '1' }));
    assert.ok(!sameWorn({ a: '1' }, { a: '1', b: '2' }));
    assert.ok(!sameWorn({ a: '1' }, { a: '2' }));
  });
  it('survives a broken file', () => {
    assert.deepEqual(readWorn(null), {});
    assert.deepEqual(readWorn('x'), {});
    assert.deepEqual(readWorn({ chess: { board: 'royal', pieces: 4 }, ludo: 3 }), { chess: { board: 'royal' } });
  });
});
