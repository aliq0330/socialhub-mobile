import assert from 'node:assert/strict';
import { test } from 'node:test';

import { asRules, createRecord, mostOf, recordFrom, takeRules } from '../spent.ts';

test('only slow pictures are taken apart, and what is left over is the rest', () => {
  const r = createRecord('giantball', 7);
  for (let i = 0; i < 90; i += 1) r.frame(16, 60, { rules: 9, scene: 1, draw: 1, chip: 1 });
  for (let i = 0; i < 9; i += 1) r.frame(40, 60, { rules: 20, scene: 5, draw: 4, chip: 1 });
  r.frame(200, 60, { rules: 30, scene: 5, draw: 4, chip: 101 });
  r.frame(0, 60); r.frame(9000, 60);
  const out = r.take(60, 'fine', 3000);
  assert.deepEqual(out.worst, { rules: 30, scene: 5, draw: 4, chip: 101, rest: 60 });
  assert.deepEqual(out.parts, { rules: 21, scene: 5, draw: 4, chip: 11, rest: 15 });
  assert.equal(mostOf(out.parts!), 'rules');
  assert.deepEqual([out.slow, out.stops, out.longest, out.seconds], [10, 1, 200, 2]);
  assert.deepEqual(recordFrom(JSON.stringify(out)), out);
});

test('thirty of thirty is not slow, and a view may not know its parts', () => {
  const r = createRecord('world', 1);
  for (let i = 0; i < 30; i += 1) r.frame(33.3, 30);
  assert.equal(r.take(30, 'low', 0).slow, 0);
  r.frame(80, 30);
  assert.equal(r.take(30, 'low', 0).parts, null);
});

test('the time of the rules is handed over once, also when they fail', () => {
  takeRules();
  assert.equal(asRules(() => 5), 5);
  assert.throws(() => asRules(() => { throw new Error('x'); }));
  assert.ok(takeRules() >= 0);
  assert.equal(takeRules(), 0);
});

test('what is not a record is thrown away', () => {
  for (const bad of [null, '', '{}', '[]', JSON.stringify({ area: 'x', at: 1 })]) assert.equal(recordFrom(bad), null);
});
