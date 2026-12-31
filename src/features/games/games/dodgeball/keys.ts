import { key, type KeyPlan } from '../../kit/arena/keys.ts';

/** The stick at the left; the throw in the corner and the other three around it in a bow, where the thumb passes. */
export const dodgeballKeys: KeyPlan = {
  unit: (w, _h, wide) => (wide ? 60 : Math.min(68, w * 0.168)),
  large: 1.14,
  stick: 2,
  keys: () => [
    { ...key('main', 'arcade.dodgeball.throw', 'flame', 1.5), side: [0, 0], up: [0, 0] },
    { ...key('pass', 'arcade.dodgeball.pass', 'swap-horizontal', 1), side: [0.13, 0], up: [1.5, 12] },
    { ...key('jump', 'arcade.dodgeball.jump', 'arrow-up', 1), side: [1.5, 6], up: [1.08, 4] },
    { ...key('slide', 'arcade.dodgeball.slide', 'arrow-down', 1), side: [1.5, 14], up: [0, 0] },
  ],
};
