import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MEMORY_DIFFICULTIES, boardSize, tileSide } from '../rules.ts';
import { GLAZE, MOTIFS, TILE_BACK, motifOf } from '../tiles.ts';

describe('memory tiles', () => {
  it('has a different motif for every pair of the largest board', () => {
    const most = Math.max(...MEMORY_DIFFICULTIES.map((d) => boardSize(d).pairs));
    assert.ok(MOTIFS.length >= most);
    assert.equal(new Set(MOTIFS.map((m) => m.id)).size, MOTIFS.length);
    // Different outlines, not only different colours.
    assert.equal(new Set(MOTIFS.map((m) => m.parts.map((p) => p.d).join())).size, MOTIFS.length);
    assert.equal(motifOf(MOTIFS.length), MOTIFS[0]);
    assert.equal(motifOf(-1), MOTIFS[MOTIFS.length - 1]);
  });

  it('is plain path data in known glazes', () => {
    for (const p of [...TILE_BACK, ...MOTIFS.flatMap((m) => m.parts)]) {
      assert.match(p.d, /^M[-0-9a-zA-Z .]+$/);
      assert.ok(p.c in GLAZE);
    }
  });

  it('fits the wall into the space a phone leaves, and never makes a tile smaller than a finger', () => {
    for (const d of MEMORY_DIFFICULTIES) {
      const { cols, rows } = boardSize(d);
      const side = tileSide(344, 500, cols, rows, 3);
      assert.ok(side >= 44 && side <= 96);
      assert.ok(side * cols + 3 * (cols - 1) <= 344, `${d}: too wide`);
      assert.ok(side * rows + 3 * (rows - 1) <= 500, `${d}: too tall`);
    }
    assert.equal(tileSide(200, 100, 5, 6, 3), 44);
  });
});
