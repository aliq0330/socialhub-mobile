import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COMMON_DEFAULTS, defaultsOf, frameGap, nextScale, readOptions, speedFactor, startScale, type GameOption } from '../options.ts';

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
});
