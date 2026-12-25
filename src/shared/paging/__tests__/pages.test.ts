import assert from 'node:assert/strict';
import { it } from 'node:test';

import { firstPageOnly, flatten, offsetPage } from '../pages.ts';

it('a full page may have a next one, a short page is the end', () => {
  assert.equal(offsetPage([1, 2], 4, 2).next, 6);
  assert.equal(offsetPage([1], 4, 2).next, null);
});
it('shows a row that came twice once', () => {
  assert.deepEqual(flatten([{ items: ['a', 'b'] }, { items: ['b', 'c'] }], (x) => x), ['a', 'b', 'c']);
  assert.equal(flatten(undefined, String), undefined);
});
it('keeps only the first page for a refresh', () => {
  assert.deepEqual(firstPageOnly({ pages: [1, 2], pageParams: [null, 5] }), { pages: [1], pageParams: [null] });
  const one = { pages: [1], pageParams: [null] };
  assert.equal(firstPageOnly(one), one);
});
