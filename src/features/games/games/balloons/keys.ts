import { key, rows, type KeyPlan } from '../../kit/arena/keys.ts';

/** The stick at the left, fire and jump under the right thumb, the other three above them. */
export const balloonsKeys: KeyPlan = {
  unit: (w, h, wide) => (wide ? Math.min(66, h * 0.17) : Math.min(68, w * 0.16)),
  large: 1.16,
  stick: 1.9,
  keys: () => rows(10,
    [key('fire', 'arcade.balloons.fire', 'locate', 1.42), key('jump', 'arcade.balloons.jump', 'arrow-up', 1.28)],
    [key('push', 'arcade.balloons.push', 'hand-left', 1.12), key('bomb', 'arcade.balloons.bomb', 'balloon', 1), key('super', 'arcade.balloons.super', 'chevron-up-circle', 1)],
  ),
};
