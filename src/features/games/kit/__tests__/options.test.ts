import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COMMON_DEFAULTS, defaultsOf, frameGap, nextScale, readOptions, speedFactor, startScale, surfaceOf, type GameOption } from '../options.ts';

const OWN: GameOption[] = [{ key: 'board', kind: 'choice', options: ['oak', 'night'], default: 'oak' }, { key: 'trails', kind: 'toggle', default: true }];

describe('game options', () => {
  it('fills everything that is missing or broken', () => {
    assert.deepEqual(readOptions(null, OWN), defaultsOf(OWN));
    assert.deepEqual(readOptions({ music: 'loud', effects: 7, speed: 'warp', haptics: 1, board: 'gold', trails: 'no', extra: 1 }, OWN), { ...defaultsOf(OWN), effects: 1 });
    assert.equal(readOptions({ music: 0, board: 'night' }, OWN).music, 0);
    assert.equal(readOptions({ music: 0, board: 'night' }, OWN).board, 'night');
  });
  it('steps the picture down only when the phone cannot keep up, and never under half', () => {
    assert.equal(nextScale(1, 58, 60), null);
    assert.equal(nextScale(1, 35, 60), 0.85);
    let s = startScale('auto');
    for (let i = 0; i < 9; i += 1) s = nextScale(s, 10, 60) ?? s;
    assert.equal(s, 0.5);
    assert.ok(speedFactor('fast') < speedFactor(COMMON_DEFAULTS.speed) && frameGap('max') === 0);
  });
  it('works out the surface of a turned phone and of a softer picture', () => {
    assert.deepEqual(surfaceOf({ w: 393, h: 700 }, 1, 3), { w: 393, h: 700, pixelW: 1179, pixelH: 2100 });
    assert.deepEqual(surfaceOf({ w: 852, h: 393 }, 0.55, 3), { w: 469, h: 216, pixelW: 1407, pixelH: 648 });
    assert.deepEqual(surfaceOf({ w: 0, h: 0 }, 1, 3), { w: 1, h: 1, pixelW: 3, pixelH: 3 });
  });
});
