import assert from 'node:assert/strict';
import test from 'node:test';

import { turnRgb } from '../turnColor.ts';
import { tableLayout, overlaps, inside } from '../tableLayout.ts';

test('turn clock colour: green 100-70 %, yellow 70-35 %, red 35-0 %, blended smoothly at the borders', () => {
  const [g0, g1] = [turnRgb(1), turnRgb(0.8)];
  assert.deepEqual(g0, g1, 'solid green well above 70 %');
  assert.deepEqual(turnRgb(0.55), [255, 213, 74], 'solid yellow in the middle');
  assert.deepEqual(turnRgb(0.1), [240, 96, 90], 'solid red below 35 %');
  assert.deepEqual(turnRgb(0), turnRgb(0.1));
  // at the borders the colour lies between the two neighbours, never jumps
  const mid = turnRgb(0.7);
  assert.ok(mid[0] > 70 && mid[0] < 255, 'between green and yellow at 70 %');
  const step = Math.abs((turnRgb(0.701)[0] ?? 0) - (turnRgb(0.699)[0] ?? 0));
  assert.ok(step < 5, `no jump at 70 % (${step})`);
  const step2 = Math.abs((turnRgb(0.351)[1] ?? 0) - (turnRgb(0.349)[1] ?? 0));
  assert.ok(step2 < 5, `no jump at 35 % (${step2})`);
  assert.deepEqual(turnRgb(5), turnRgb(1));
  assert.deepEqual(turnRgb(-1), turnRgb(0));
});

test('without the action column the felt gets its room and nothing overlaps', () => {
  for (const [w, h, i] of [[667, 375, { left: 0, right: 0, top: 0, bottom: 0 }], [844, 390, { left: 47, right: 47, top: 0, bottom: 21 }], [932, 430, { left: 59, right: 59, top: 0, bottom: 21 }], [640, 360, { left: 0, right: 0, top: 24, bottom: 0 }], [1133, 744, { left: 0, right: 0, top: 24, bottom: 20 }]] as const) {
    const a = tableLayout(w, h, i, true);
    const b = tableLayout(w, h, i, false);
    assert.equal(b.actions.w, 0, `${w}x${h}: no action column`);
    assert.ok(b.grid.cellW >= a.grid.cellW && b.felt.w >= a.felt.w, `${w}x${h}: felt and cells are not smaller (${a.grid.cellW} -> ${b.grid.cellW})`);
    const cols = [b.discard[3], b.plate[3], b.felt, b.info, b.pairs, b.plate[1]];
    for (let k = 0; k + 1 < cols.length; k++) assert.ok(!overlaps(cols[k] as never, cols[k + 1] as never), `${w}x${h}: columns ${k} and ${k + 1} apart`);
    for (const r of [b.felt, b.info, b.pairs]) assert.ok(inside(r, w, h), `${w}x${h}: inside the screen`);
    assert.ok(b.grid.laneX[1] + b.grid.cellW * 13 <= b.felt.w - 6 + 0.5, `${w}x${h}: both lanes inside the felt`);
  }
});
