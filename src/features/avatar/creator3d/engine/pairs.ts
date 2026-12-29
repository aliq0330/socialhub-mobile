import { PAIR_STAND } from './pairData.ts';

/**
 * Movements two people do together, and the signing of a wedding (`assets/avatars/pairs.glb`, built by tools/avatars/build_pairs.py). The two halves were
 * fitted to each other: they are right only when each one stands at its own place of the pair (`pairPlace`) and both are held at the same second
 * (`AvatarRig.seek`). Names are file data.
 */
export const PAIR_CLIPS = [
  'Kissing_lead', // i18n-ignore: clip name inside the GLB file
  'Kissing_follow', // i18n-ignore: clip name inside the GLB file
  'Handshake_lead', // i18n-ignore: clip name inside the GLB file
  'Handshake_follow', // i18n-ignore: clip name inside the GLB file
  'Salsa_pair_lead', // i18n-ignore: clip name inside the GLB file
  'Salsa_pair_follow', // i18n-ignore: clip name inside the GLB file
  'Arm_in_arm_lead', // i18n-ignore: clip name inside the GLB file
  'Arm_in_arm_follow', // i18n-ignore: clip name inside the GLB file
  'Signing_lead', // i18n-ignore: clip name inside the GLB file
  'Signing_follow', // i18n-ignore: clip name inside the GLB file
] as const;
export type PairClipId = (typeof PAIR_CLIPS)[number];
export type PairName = keyof typeof PAIR_STAND;
export type PairRole = 'lead' | 'follow';
const NAMES: ReadonlySet<string> = new Set(PAIR_CLIPS);
export const isPairClip = (name: string): name is PairClipId => NAMES.has(name);

/** How long each one is, in seconds (a test compares them with the file). */
export const PAIR_SECONDS: Readonly<Record<PairName, number>> = { Kissing: 7.07, Handshake: 4.37, Salsa_pair: 50.8, Arm_in_arm: 1.133 };

/** A place in a room: metres, `rot` 0 looks towards +z, a quarter turn towards +x (the world's headings). */
export interface PairPlace {
  x: number;
  z: number;
  rot: number;
}

/** Where a half stands when the middle of the pair is at `middle` and its lead looks about towards `middle.rot`; `end`: where the movement leaves them. */
export function pairPlace(name: PairName, role: PairRole, middle: PairPlace, end = false): PairPlace {
  const [x, z, turn] = PAIR_STAND[name][role][end ? 1 : 0];
  const s = Math.sin(middle.rot);
  const c = Math.cos(middle.rot);
  // the pair's x is to the left of somebody who looks along its z
  return { x: middle.x + z * s - x * c, z: middle.z + z * c + x * s, rot: middle.rot - turn };
}
