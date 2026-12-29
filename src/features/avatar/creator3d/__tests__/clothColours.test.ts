import assert from 'node:assert/strict';
import { it } from 'node:test';

import { CLOTH_COLOURS } from '../engine/clothColours.ts';
import { CLOTHES } from '../engine/clothes.ts';

it('every garment has its colour and length for the figures seen from afar (tools/avatars/cloth_colours.py)', () => {
  assert.deepEqual(Object.keys(CLOTH_COLOURS).sort(), CLOTHES.map((c) => c.id).sort());
  for (const [id, v] of Object.entries(CLOTH_COLOURS)) assert.match(v, /^[0-9a-f]{6}[012]$/, id);
  for (const id of ['male_top_grey_hoodie', 'male_top_black_tuxedo', 'female_top_white_blouse'] as const) assert.equal(CLOTH_COLOURS[id][6], '2', id);
});
