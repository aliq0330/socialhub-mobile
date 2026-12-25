import type { GameOption } from '../../kit/options';
import { useGameOptions, type OptionsHandle } from '../../kit/useGameOptions';

/** Own settings of Rüzgâr Kuryeleri; the phone is held on its side unless the player chooses upright, like every game with a character. */
export const RIDE_OPTIONS: readonly GameOption[] = [{ key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' }];

export const useRideOptions = (): OptionsHandle => useGameOptions('subway', RIDE_OPTIONS);
