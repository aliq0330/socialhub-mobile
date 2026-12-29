import { useSounds } from './useSounds';
import { useLoop } from './useLoop';

const EFFECTS = {
  cup: [require('../../../../assets/venues/sounds/cup.m4a') as number, 0.45],
  pour: [require('../../../../assets/venues/sounds/pour.m4a') as number, 0.45],
  pop: [require('../../../../assets/venues/sounds/popcorn.m4a') as number, 0.4],
} as const;
/** Made by our own code (`tools/venues/sounds.py`): machines that play for themselves somewhere in the hall. */
const HALL = 'https://aliq0330.github.io/socialhub-mobile/media/arcade/hall.m4a';

/** The machines of the arcade from afar, and the snack bar. */
export function useArcadeSound(on: boolean): (name: keyof typeof EFFECTS, share?: number) => void {
  useLoop(on ? HALL : null, 0.16);
  return useSounds<keyof typeof EFFECTS>(on, EFFECTS);
}
