import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AnimationController } from '../animation.ts';
import { WHEEL_POP, WHEEL_SLICES, slicePath, sliceAngle, wheelGeometry, wheelHit, wheelPoint } from '../../../../shared/venue/wheelShape.ts';
import { DANCE_WHEEL, MOVE_WHEEL, REACTION_WHEEL, getEmote } from '../../../../shared/venue/emotes.ts';

describe('emote wheel', () => {
  it('has three full pages of known emotes: reactions, body moves, dances', () => {
    assert.equal(REACTION_WHEEL.length, WHEEL_SLICES);
    assert.equal(MOVE_WHEEL.length, WHEEL_SLICES);
    assert.equal(new Set(DANCE_WHEEL).size, WHEEL_SLICES);
    for (const id of REACTION_WHEEL) assert.equal(getEmote(id)?.kind, 'reaction', id);
    for (const id of [...MOVE_WHEEL, ...DANCE_WHEEL]) assert.equal(getEmote(id)?.kind, undefined, id);
    for (const id of [...REACTION_WHEEL, ...MOVE_WHEEL, ...DANCE_WHEEL]) assert.ok(id.length <= 24, `${id} fits the packet limit`);
  });

  it('finds the slice under the finger: first at the top, then clockwise', () => {
    for (let i = 0; i < WHEEL_SLICES; i += 1) {
      const p = wheelPoint(0, 0, 100, sliceAngle(i));
      assert.deepEqual(wheelHit(p.x, p.y, 156, 62), { kind: 'slice', index: i }, `slice ${i}`);
    }
    const edge = wheelPoint(0, 0, 100, -22);
    assert.deepEqual(wheelHit(edge.x, edge.y, 156, 62), { kind: 'slice', index: 0 });
    assert.deepEqual(wheelHit(0, -10, 156, 62), { kind: 'centre' });
    assert.deepEqual(wheelHit(0, -(156 + WHEEL_POP + 1), 156, 62), { kind: 'outside' });
    assert.equal(wheelHit(0, -(156 + WHEEL_POP - 1), 156, 62).kind, 'slice');
  });

  it('draws a closed ring slice', () => {
    const d = slicePath(170, 170, 156, 62, 0);
    assert.match(d, /^M [\d.]+ [\d.]+ L .* A 156 156 0 0 1 .* A 62 62 0 0 0 .* Z$/);
    assert.ok(!d.includes('NaN'));
  });

  it('fits between the top buttons and the joystick on common screens', () => {
    for (const [width, height, insetTop, insetBottom] of [[390, 844, 47, 34], [375, 667, 20, 0], [440, 956, 62, 34], [360, 740, 24, 24], [1280, 800, 0, 0]] as const) {
      const top = insetTop + 114;
      const bottom = insetBottom + 146;
      const g = wheelGeometry(width, height, top, bottom);
      assert.ok(g.centreY + g.radius <= height - bottom, `${width}x${height}: above the joystick`);
      assert.ok(g.tabsTop >= top, `${width}x${height}: page switch below the top buttons`);
      assert.ok(g.centreX - g.radius - WHEEL_POP >= 0 && g.centreX + g.radius + WHEEL_POP <= width, `${width}x${height}: inside the sides`);
      assert.ok(g.radius >= 120, `${width}x${height}: big enough to hit, got ${g.radius}`);
    }
  });
});

describe('reaction pictures above the head', () => {
  it('stay while walking, leave the body animation alone and expire', () => {
    const a = new AnimationController();
    a.play('dance', 0);
    assert.equal(a.play('eHeart', 100), 'idle');
    assert.equal(a.resolve('idle', 200), 'dance', 'the dance goes on');
    assert.equal(a.resolve('walk', 300), 'walk');
    assert.equal(a.reaction(400), 'eHeart', 'walking keeps the picture');
    a.play('eClap', 500);
    assert.equal(a.reaction(600), 'eClap', 'a new one replaces it');
    assert.equal(a.reaction(3600), null);
  });
});
