import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { HALF_X, R, type Layout } from '../engine/physics.ts';
import { guideOf } from '../view/guide.ts';

const at = (cue: readonly [number, number], ball: readonly [number, number] | null): Layout => [cue, ball] as unknown as Layout;

describe('pool: the aiming line', () => {
  it('a full hit sends the ball straight on and has no way for the cue ball', () => {
    const g = guideOf(at([0, 0], [0.5, 0]), 1, 0);
    assert.equal(g.ball, 1);
    assert.ok(Math.abs(g.far - (0.5 - 2 * R)) < 1e-9 && Math.abs(g.full - 1) < 1e-9 && g.cue === null);
  });
  it('a cut: the two ways stand at a right angle', () => {
    const g = guideOf(at([0, 0], [0.5, R]), 1, 0);
    assert.ok(g.hit && g.cue);
    assert.ok(Math.abs(g.hit.x * g.cue.x + g.hit.z * g.cue.z) < 1e-9);
    assert.ok(g.hit.z > 0 && g.cue.z < 0);
  });
  it('nothing in the way: the cushion gives the ball back; balls behind or beside do not count', () => {
    const g = guideOf(at([0, 0], [-0.5, 0]), 1, 0);
    assert.equal(g.ball, null);
    assert.ok(Math.abs(g.far - (HALF_X - R)) < 1e-9 && g.cue!.x === -1);
    assert.equal(guideOf(at([0, 0], [0.5, 2.1 * R]), 1, 0).ball, null);
  });
});
