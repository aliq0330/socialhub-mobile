import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { filterVenueIds, toColumns } from '../domain/explore.ts';

const ids = ['beach', 'cafe', 'park', 'concert-arena', 'nightclub', 'game-arcade'];
const nobody = () => 0;

describe('explore mosaic', () => {
  it('puts the design venues first and keeps the others', () => {
    assert.deepEqual(filterVenueIds(ids, 'all', nobody), ['nightclub', 'cafe', 'game-arcade', 'concert-arena', 'park', 'beach']);
  });
  it('filters by what is live, music and games', () => {
    assert.deepEqual(filterVenueIds(ids, 'live', (id) => (id === 'cafe' ? 2 : 0)), ['cafe']);
    assert.deepEqual(filterVenueIds(ids, 'music', nobody), ['nightclub', 'concert-arena']);
    assert.deepEqual(filterVenueIds(ids, 'games', nobody), ['cafe', 'game-arcade']);
    assert.deepEqual(filterVenueIds(ids, 'communities', nobody), []);
  });
  it('deals into two columns', () => {
    assert.deepEqual(toColumns([1, 2, 3]), [[1, 3], [2]]);
  });
});
