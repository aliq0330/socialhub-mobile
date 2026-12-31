import { key, rows, type KeyPlan } from '../../kit/arena/keys.ts';

/** The stick at the left; jump and swing below, shoot and pull above them. */
export const giantballKeys: KeyPlan = {
  unit: (w, h, wide) => (wide ? Math.min(70, h * 0.18) : Math.min(72, w * 0.175)),
  large: 1.16,
  stick: 1.9,
  keys: () => rows(10,
    [key('jump', 'arcade.giantball.jump', 'arrow-up', 1.22), key('swing', 'arcade.giantball.swing', 'git-commit', 1.22)],
    [key('shoot', 'arcade.giantball.shoot', 'flash', 1.22), key('pull', 'arcade.giantball.pull', 'magnet', 1)],
  ),
};
