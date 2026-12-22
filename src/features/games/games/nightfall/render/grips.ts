import type { WeaponId } from '../engine/weapons.ts';

/**
 * Where hands and shoulder touch each weapon model (metres, model space: barrel toward -z, up +y; read off the models). `muzzle` is
 * the barrel's end, `mag` where the left hand goes on a reload, `eject` where the empty case leaves.
 */
export interface Grip {
  right: [number, number, number];
  left: [number, number, number];
  butt: [number, number, number] | null;
  mag: [number, number, number];
  muzzle: [number, number, number];
  eject: [number, number, number];
}

export const GRIPS: Record<WeaponId, Grip> = {
  volk: { right: [0, -0.035, 0.148], left: [0, 0.028, -0.17], butt: [0, 0.0, 0.41], mag: [0, -0.1, -0.04], muzzle: [0, 0.0531, -0.4664], eject: [0.03, 0.07, 0.02] },
  talon: { right: [0, -0.05, 0.1], left: [0, 0.022, -0.17], butt: [0, 0.01, 0.366], mag: [0, -0.1, -0.06], muzzle: [0, 0.0491, -0.4704], eject: [0.03, 0.06, 0.03] },
  hornet: { right: [0, -0.045, 0.1], left: [0, 0.004, -0.13], butt: [0, 0.0, 0.32], mag: [0, -0.1, 0], muzzle: [0, 0.0294, -0.2976], eject: [0.03, 0.05, 0.02] },
  longbow: { right: [0, -0.06, 0.15], left: [0, -0.035, -0.2], butt: [0, -0.05, 0.45], mag: [0.02, 0.015, 0.11], muzzle: [0, 0.0068, -0.7072], eject: [0.03, 0.03, 0.06] },
  breacher: { right: [0, -0.02, 0.07], left: [0, -0.02, -0.36], butt: [0, -0.055, 0.326], mag: [0, -0.02, -0.03], muzzle: [0, 0.0285, -0.67], eject: [0.03, 0.03, -0.05] },
  viper: { right: [0, -0.034, 0.012], left: [0, -0.045, 0.004], butt: null, mag: [0, -0.09, 0.02], muzzle: [0, 0.0382, -0.148], eject: [0.015, 0.05, -0.03] },
  judge: { right: [0, -0.05, 0.022], left: [0, -0.06, 0.012], butt: null, mag: [0, -0.13, 0.04], muzzle: [0, 0.0681, -0.2022], eject: [0.015, 0.08, -0.05] },
  knife: { right: [0, 0.003, -0.012], left: [0, -0.1, 0.1], butt: null, mag: [0, 0, 0], muzzle: [0, 0.0068, -0.2508], eject: [0, 0, 0] },
};

export type HandStep = { /** 0 at the front grip .. 1 at the magazine. */ mag: number; /** Metres the hand has pulled away downward. */ down: number; /** How far the weapon leans. */ lean: number; /** A short push when the magazine seats. */ seat: number };

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Left hand during a reload (p 0..1): to the magazine, pull it out, bring the new one, seat it, back to the front grip. */
export function reloadStep(p: number): HandStep {
  if (p < 0 || p >= 1) return { mag: 0, down: 0, lean: 0, seat: 0 };
  const mag = smooth(p / 0.14) * (1 - smooth((p - 0.78) / 0.16));
  const down = smooth((p - 0.17) / 0.16) * (1 - smooth((p - 0.46) / 0.17));
  const lean = smooth(p / 0.16) * (1 - smooth((p - 0.8) / 0.2));
  const seat = Math.max(0, 1 - Math.abs(p - 0.66) / 0.05);
  return { mag, down, lean, seat };
}
