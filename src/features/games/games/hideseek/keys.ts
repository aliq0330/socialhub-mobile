import { key, rows, type KeyPlan } from '../../kit/arena/keys.ts';

const spin = (id: string, icon: string) => key(id, 'arcade.hideseek.spin', icon, 0.9);

/** The stick at the left; turn (or touch) and strike under the right thumb, the radar above. The two keys that turn a thing round lie beside it, on an upright phone at both edges. */
export const hideseekKeys: KeyPlan = {
  unit: (w, _h, wide) => (wide ? 62 : Math.min(70, w * 0.172)),
  large: 1.16,
  stick: 2,
  pairs: [['spinLeft', 'spinRight']],
  keys: (wide) => {
    const main = [key('main', 'arcade.hideseek.turn', 'color-wand', 1.28), key('strike', 'arcade.hideseek.strike', 'flash', 1)];
    const radar = key('radar', 'arcade.hideseek.radar', 'radio', 1);
    const trick = key('trick', 'arcade.hideseek.trickKey', 'color-wand', 1);
    if (wide) return rows(10, main, [radar, trick, spin('spinRight', 'arrow-redo'), spin('spinLeft', 'arrow-undo')]);
    return [
      ...rows(10, main, [radar, trick]),
      { ...spin('spinRight', 'arrow-redo'), side: [0, 0], up: [2.28, 40] },
      { ...spin('spinLeft', 'arrow-undo'), side: [0, 0], up: [2.28, 40], left: true },
    ];
  },
};
