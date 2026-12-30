import { crewCreatorConfig } from '@/features/avatar';
import type { AvatarCreatorConfig } from '@/features/avatar/public';

/** So many different looks the computer's players of one match have on an old phone. */
const LOOKS = 4;

/**
 * The avatars of a match for the class of the phone. People always look like themselves. The computer's players wear one of four looks on an old phone
 * (their pictures are then loaded once for two of them): so everybody can be drawn as a person instead of a stand-in.
 */
export function crewLooks(configs: readonly AvatarCreatorConfig[], detail: number): readonly AvatarCreatorConfig[] {
  if (detail >= 0.7) return configs;
  return configs.map((c, i) => (i >= LOOKS && JSON.stringify(c) === JSON.stringify(crewCreatorConfig(i)) ? crewCreatorConfig(i % LOOKS) : c));
}

/** How far a figure away from the camera is thinned (`thinFigure`: body, head): metres. */
export const thinOf = (detail: number): [number, number] => (detail < 0.7 ? [0.046, 0.02] : detail < 1 ? [0.028, 0.013] : [0.026, 0.012]);
