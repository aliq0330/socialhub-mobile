import { useEffect, useState } from 'react';

import { cafeSongAt, cafeSongUrl } from '../engine/cafeMusic';

import { usePlaceMusic } from './usePlaceMusic';
import { useSounds } from './useSounds';

const EFFECTS = {
  cup: [require('../../../../assets/venues/sounds/cup.m4a') as number, 0.4],
  pour: [require('../../../../assets/venues/sounds/pour.m4a') as number, 0.4],
  steam: [require('../../../../assets/venues/sounds/espresso.m4a') as number, 0.2],
  pop: [require('../../../../assets/venues/sounds/popcorn.m4a') as number, 0.42],
} as const;
const FOYER = 0.13;

/** The cinema before the film: the soft jazz of the café in the foyer (`music`), and the snack bar (`on`). Quiet in the hall and as soon as a film runs. */
export function useFoyerSound(on: boolean, music: boolean): (name: keyof typeof EFFECTS, share?: number) => void {
  const [song, setSong] = useState(() => cafeSongAt(Date.now()));
  useEffect(() => {
    if (!music) return undefined;
    const now = cafeSongAt(Date.now());
    if (now.id !== song.id || Math.abs(now.startedAt - song.startedAt) > 1500) setSong(now);
    const id = setTimeout(() => setSong(cafeSongAt(Date.now() + 50)), Math.max(500, now.endsAt - Date.now()));
    return () => clearTimeout(id);
  }, [music, song]);
  usePlaceMusic(music ? cafeSongUrl(song.id) : null, song.startedAt, FOYER);
  return useSounds<keyof typeof EFFECTS>(on, EFFECTS);
}
