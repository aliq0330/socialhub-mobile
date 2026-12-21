import assert from 'node:assert/strict';
import test from 'node:test';

import { floorPixels, hash2, roomShade, shadePixels, wallPixels } from '../room.ts';

test('room: hash noise is deterministic and in 0..1', () => {
  for (let i = 0; i < 200; i++) {
    const v = hash2(i, i * 7 - 50, 3);
    assert.ok(v >= 0 && v <= 1);
    assert.equal(v, hash2(i, i * 7 - 50, 3));
  }
  assert.notEqual(hash2(1, 2), hash2(2, 1));
});

test('room: the lamp light pool is clear under the table and darkens smoothly toward the walls', () => {
  assert.equal(roomShade(0), 0);
  assert.equal(roomShade(0.9), 0, 'the table (1.42 m wide) stays fully lit');
  let last = 0;
  for (let r = 0; r <= 3; r += 0.05) { const v = roomShade(r); assert.ok(v >= last - 1e-12); last = v; }
  assert.ok(Math.abs(roomShade(5) - 0.82) < 1e-12);
  const px = shadePixels(32, 3.2);
  const alpha = (x: number, y: number) => px[(y * 32 + x) * 4 + 3] as number;
  assert.equal(alpha(16, 16), 0);
  assert.ok(alpha(0, 0) > 180, 'the corners are dark');
});

test('room: floor boards and the wall are full, opaque, warm pictures that repeat without a visible seam at the wrap', () => {
  const f = floorPixels(64);
  assert.equal(f.length, 64 * 64 * 4);
  for (let i = 3; i < f.length; i += 4) assert.equal(f[i], 255);
  for (let i = 0; i < f.length; i += 4) assert.ok((f[i] as number) >= (f[i + 2] as number), 'wood: more red than blue');
  const w = wallPixels(64, 128);
  const lum = (y: number) => { let s = 0; for (let x = 0; x < 64; x++) { const i = (y * 64 + x) * 4; s += (w[i] as number) + (w[i + 1] as number) + (w[i + 2] as number); } return s / 64; };
  // bottom row = floor level (panelling, dark), top row = wallpaper (lighter)
  assert.ok(lum(127) < lum(0), 'panelling below, lighter wallpaper above');
  // the pattern repeats every 16 px across, so a 64 px wide wall tiles seamlessly
  for (let y = 0; y < 30; y++) { const i = (y * 64) * 4; const j = (y * 64 + 16) * 4; assert.ok(Math.abs((w[i] as number) - (w[j] as number)) < 12); }
});
