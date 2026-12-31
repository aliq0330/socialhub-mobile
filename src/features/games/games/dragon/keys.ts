import { key, rows, type KeyPlan } from '../../kit/arena/keys.ts';

/** The stick at the left; jump and push under the right thumb; the button that turns the camera back above them. */
export const dragonKeys: KeyPlan = {
  unit: (w, _h, wide) => (wide ? 66 : Math.min(76, w * 0.19)),
  large: 1.16,
  stick: 1.9,
  keys: () => rows(10,
    [key('jump', 'arcade.dragon.jump', 'arrow-up', 1.28), key('push', 'arcade.dragon.push', 'hand-left', 1)],
    [key('straighten', 'arcade.dragon.straighten', 'compass', 0, 0, 46)],
  ).map((k) => (k.id === 'straighten' ? { ...k, h: [0, 46] as const } : k)),
};
