import assert from 'node:assert/strict';
import test from 'node:test';

import { onFloor, pick, type V3 } from '../pick.ts';
import { plansOf } from '../plan.ts';
import { modernVilla } from '../templates/villa.ts';
import { elevation } from '../types.ts';

const doc = modernVilla();
const plans = plansOf(doc);
const down: V3 = [0.0001, -1, 0.0001];
const opt = { level: 0, outside: () => 0 };

test('straight from above a finger touches the furniture, the floor, the pool and the lawn', () => {
  const bed = doc.items.find((i) => i.k === 'bed-panel')!;
  assert.equal(pick(doc, plans, [bed.x, 20, bed.z], down, { ...opt, level: 1 })?.id, bed.id);
  const floor = pick(doc, plans, [2.2, 20, 3.9], down, opt);
  assert.equal(floor?.kind, 'room');
  assert.equal(floor?.room?.info?.use, 'living');
  assert.equal(pick(doc, plans, [6, 20, 9.5], down, opt)?.kind, 'area');
  assert.equal(pick(doc, plans, [-14, 20, 0], down, opt)?.kind, 'ground');
});

test('from the front the wall, the door in it and what stands behind an open wall', () => {
  const y = elevation(doc, 0) + 1.2;
  const ahead: V3 = [0, 0, -1];
  const door = pick(doc, plans, [0.1, y, 12], ahead, { ...opt, only: ['opening', 'wall'] });
  assert.equal(door?.kind, 'opening');
  assert.equal(doc.openings.find((o) => o.id === door?.id)?.k, 'entrance');
  const wall = pick(doc, plans, [-7.2, y, 12], ahead, { ...opt, only: ['opening', 'wall'] });
  assert.equal(wall?.kind, 'wall');
  const low = pick(doc, plans, [-7.2, y, 12], ahead, { ...opt, only: ['opening', 'wall'], wallTop: () => 0.3 });
  assert.equal(low, null);
});

test('a ray that looks up never meets the floor', () => {
  assert.equal(onFloor([0, 1, 0], [0, 0.4, -1], 0), null);
  assert.deepEqual(onFloor([0, 1, 0], [1, -1, 0], 0), [1, 0]);
});
