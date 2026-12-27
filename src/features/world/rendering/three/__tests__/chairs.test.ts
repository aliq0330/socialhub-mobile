import assert from 'node:assert/strict';
import { test } from 'node:test';

// @ts-expect-error a tool without types
import { chairsOf } from '../../../../../../tools/venues/chairs.mjs';

/** Below this a model has no real back (a stool, a cube to sit on). */
const HAS_BACK = 0.09;

test('no chair of an open venue stands the wrong way round', () => {
  for (const venue of ['cafe', 'nightclub', 'cinema-hall', 'wedding-registry-office', 'game-arcade']) {
    const chairs = (chairsOf(venue) as { seat: string; model: string | null; strength?: number; right?: number }[]).filter((c) => c.model && (c.strength ?? 0) >= HAS_BACK);
    for (const c of chairs) assert.ok(c.right! > 0.8, `${venue} ${c.seat}: ${c.model} looks away from the person (${c.right!.toFixed(2)})`);
  }
});
