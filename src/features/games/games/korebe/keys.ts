import { key, rows, type KeyPlan } from '../../kit/arena/keys.ts';

/** The stick at the left; run is the wide key below, the other two stand on it, the breath lies on top. */
export const korebeKeys: KeyPlan = {
  unit: (w, _h, wide) => (wide ? 64 : Math.min(72, w * 0.178)),
  large: 1.16,
  stick: 2,
  keys: () => rows(10,
    [key('run', 'arcade.korebe.run', 'walk', 2, 0.78, 26)],
    [key('main', 'arcade.korebe.catch', 'hand-left', 1.22), key('dash', 'arcade.korebe.dash', 'flash', 1)],
    [{ ...key('breath', 'arcade.kit.keyBreath', 'pulse', 2, 0, 26), h: [0, 12] }],
  ),
};
