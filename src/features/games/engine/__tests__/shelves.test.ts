import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GAME_MANIFESTS } from '../catalog.ts';
import { SHELVES, SHELF_IDS, onShelf, shelfOf, shelved } from '../shelves.ts';

describe('the shelves of the Games page', () => {
  it('hold every game exactly once', () => {
    const all = SHELF_IDS.flatMap((s) => [...SHELVES[s]] as string[]);
    assert.deepEqual(all.toSorted(), GAME_MANIFESTS.map((m) => m.id).toSorted());
    for (const m of GAME_MANIFESTS) assert.ok(shelfOf(m.id), m.id);
    assert.equal(shelfOf('something_new'), null);
  });

  it('show only what the server offers, in the order of the shelf', () => {
    const some = [{ id: 'domino' }, { id: 'chess' }, { id: 'okey' }, { id: 'something_new' }];
    assert.deepEqual(onShelf(some, 'board').map((g) => g.id), ['chess', 'domino']);
    assert.deepEqual(shelved(some).map((s) => s.shelf), ['cards', 'board']);
  });
});
