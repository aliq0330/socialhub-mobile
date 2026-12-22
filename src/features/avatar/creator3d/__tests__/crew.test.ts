import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CREW_LOOKS, crewCreatorConfig } from '../crew.ts';

test('every look of the computer crew is different, and nothing of it was dropped as unknown', () => {
  const all = Array.from({ length: CREW_LOOKS }, (_, i) => crewCreatorConfig(i));
  assert.equal(new Set(all.map((c) => `${c.top}|${c.hair}`)).size, CREW_LOOKS);
  for (const c of all) assert.ok(c.top, JSON.stringify(c));
  assert.equal(all.filter((c) => c.sex === 'female').length, CREW_LOOKS / 2);
  assert.equal(crewCreatorConfig(CREW_LOOKS + 1), all[1]);
});
