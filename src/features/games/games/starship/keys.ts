import { key, rows, type KeyPlan } from '../../kit/arena/keys.ts';

/** The stick at the left; use (or freeze) and report below, above them what only the traitor has. */
export const starshipKeys: KeyPlan = {
  unit: (w, _h, wide) => (wide ? 62 : Math.min(72, w * 0.178)),
  large: 1.15,
  stick: 2,
  keys: () => rows(10,
    [key('main', 'arcade.starship.use', 'hand-left', 1.28), key('report', 'arcade.starship.report', 'notifications', 1)],
    [key('vent', 'arcade.starship.vent', 'enter', 1), key('sabotage', 'arcade.starship.sabotageShort', 'skull', 1)],
    [key('work', 'arcade.starship.work', 'construct', 2, 0.74, 10)],
  ),
};
