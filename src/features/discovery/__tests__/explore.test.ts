import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { filterVenueIds, toColumns } from '../domain/explore.ts';

const ids = ['beach', 'cafe', 'park', 'concert-arena', 'nightclub', 'game-arcade'];
const nobody = () => 0;

describe('explore mosaic', () => {
  it('puts the design venues first and keeps the others', () => {
    assert.deepEqual(filterVenueIds(ids, 'all', nobody), ['concert-arena', 'game-arcade', 'park', 'nightclub', 'beach', 'cafe']);
  });
  it('filters by what is live, music and games', () => {
    assert.deepEqual(filterVenueIds(ids, 'live', (id) => (id === 'cafe' ? 2 : 0)), ['cafe']);
    assert.deepEqual(filterVenueIds(ids, 'music', nobody), ['concert-arena', 'nightclub']);
    assert.deepEqual(filterVenueIds(ids, 'games', nobody), ['game-arcade']);
    assert.deepEqual(filterVenueIds(ids, 'communities', nobody), []);
  });
  it('deals into two columns', () => {
    assert.deepEqual(toColumns([1, 2, 3]), [[1, 3], [2]]);
  });
});
