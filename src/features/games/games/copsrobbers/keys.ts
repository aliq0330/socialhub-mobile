import { key, rows, type KeyPlan } from '../../kit/arena/keys.ts';

/** The stick at the left; catch (or slide) and run under the right thumb, jump and the whistle (or smoke) above, the breath below. */
export const copsrobbersKeys: KeyPlan = {
  unit: (w, h, wide) => (wide ? Math.min(66, h * 0.17) : Math.min(68, w * 0.165)),
  large: 1.16,
  stick: 1.95,
  hide: (options) => (options.run === 'hold' ? [] : ['run']),
  keys: () => rows(9,
    [{ ...key('breath', 'arcade.kit.keyBreath', 'pulse', 2.6, 0, 10), h: [0, 9] }],
    [key('main', 'arcade.copsrobbers.catch', 'hand-left', 1.42), key('run', 'arcade.copsrobbers.run', 'walk', 1.18)],
    [key('jump', 'arcade.copsrobbers.jump', 'arrow-up', 1), key('use', 'arcade.copsrobbers.whistle', 'megaphone', 1)],
  ),
};
