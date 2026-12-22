import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { orderVenues, sortCategories } from '../engine/discoverOrder.ts';

const ids = ['park', 'beach', 'cafe', 'mine', 'restaurant'];
const none = () => 0;

describe('the order of the world tab', () => {
  it('shows the venue you are in first', () => {
    assert.equal(orderVenues(ids, { favorites: [], people: (id) => (id === 'park' ? 5 : 0), current: 'cafe' }).hero, 'cafe');
  });

  it('else the busiest venue, else the beach', () => {
    assert.equal(orderVenues(ids, { favorites: [], people: (id) => (id === 'park' ? 5 : 0), current: null }).hero, 'park');
    assert.equal(orderVenues(ids, { favorites: [], people: none, current: null }).hero, 'beach');
    assert.equal(orderVenues([], { favorites: [], people: none, current: null }).hero, null);
  });

  it('puts favourites first and custom venues last', () => {
    assert.deepEqual(orderVenues(ids, { favorites: ['park'], people: none, current: null }).rest, ['park', 'cafe', 'restaurant', 'mine']);
  });

  it('orders the category chips as designed', () => {
    assert.deepEqual(sortCategories(['civic', 'social', 'sports', 'social', 'entertainment']), ['entertainment', 'social', 'sports', 'civic']);
  });
});
