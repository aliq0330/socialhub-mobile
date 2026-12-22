import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { LIGHT_CELL, LIGHT_COLS, LIGHT_SLICES, mapFingerprint } from '../lightGrid.ts';
import { INDUSTRIAL_DISTRICT as MAP } from '../map.ts';

describe('NIGHTFALL baked light', () => {
  const meta = JSON.parse(readFileSync(join(process.cwd(), 'assets', 'nightfall', 'textures', 'light.json'), 'utf8')) as { fingerprint: string; width: number; height: number };
  it('was baked from the map as it is now', () => {
    assert.equal(meta.fingerprint, mapFingerprint(MAP), 'the map changed: run tools/nightfall/bake_light.mts, then tools/nightfall/build_pictures.py');
  });
  it('has one cell per 25 cm for every slice', () => {
    assert.equal(meta.width, Math.ceil((MAP.bounds.x1 - MAP.bounds.x0) / LIGHT_CELL) * LIGHT_COLS);
    assert.equal(meta.height, Math.ceil((MAP.bounds.z1 - MAP.bounds.z0) / LIGHT_CELL) * Math.ceil(LIGHT_SLICES.length / LIGHT_COLS));
  });
  it('a moved wall changes the fingerprint', () => {
    const boxes = MAP.boxes.map((b, i) => (i === 5 ? { ...b, max: [b.max[0] + 1, b.max[1], b.max[2]] as typeof b.max } : b));
    assert.notEqual(mapFingerprint({ ...MAP, boxes }), mapFingerprint(MAP));
  });
});
