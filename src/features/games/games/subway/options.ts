import type { GameOption } from '../../kit/options';
import type { CommonOption } from '../../kit/settings/useKitTabs';
import { useGameOptions, type OptionsHandle } from '../../kit/useGameOptions';

/** Own settings of Rüzgâr Kuryeleri; the phone is held on its side unless the player chooses upright, like every game with a character. */
export const RIDE_OPTIONS: readonly GameOption[] = [{ key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' }];

/** What the settings screen of the ride needs to know; the ride has its own sounds, so it is not a whole kit. */
export const RIDE_KIT = { id: 'subway', options: RIDE_OPTIONS, is3d: true, without: ['speed', 'confirm', 'bigText'] satisfies CommonOption[] } as const;

export const useRideOptions = (): OptionsHandle => useGameOptions('subway', RIDE_OPTIONS);
