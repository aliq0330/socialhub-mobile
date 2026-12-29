import { useRef } from 'react';

import { farFromFloor } from '../engine/clubSound';
import { trackFarUrl, trackUrl } from '../engine/tracks';

import { usePlaceMusic } from './usePlaceMusic';
import { useSounds } from './useSounds';

const FILES = {
  cup: [require('../../../../assets/venues/sounds/cup.m4a') as number, 0.3],
  shake: [require('../../../../assets/venues/sounds/shaker.m4a') as number, 0.42],
  pour: [require('../../../../assets/venues/sounds/pour.m4a') as number, 0.5],
  cheer: [require('../../../../assets/venues/sounds/cheer.m4a') as number, 0.45],
} as const;
export type ClubEffect = keyof typeof FILES;
const FLOOR = 0.75;
const FAR = 0.5;

/**
 * The music of the club as it sounds from where one stands: full on the dance floor, only its body at the bar, in the booths and by the doors, where one wants to talk. Two files
 * of the same track (`public/media/club`, `club/far`) that run at the same second; one goes softly into the other. The bar is heard where the music is not.
 */
export function useClubSound(on: boolean, track: string | null, startedAt: number, at: { x: number; z: number } | null): { play: (name: ClubEffect, share?: number) => void; far: boolean } {
  const was = useRef(true); // one comes in through the doors
  if (at) was.current = farFromFloor(at, was.current);
  const far = was.current;
  // each file is opened when it is first needed: two streams at once while the venue loads are too much for a phone
  const used = useRef({ near: false, far: false });
  if (at) used.current[far ? 'far' : 'near'] = true;
  usePlaceMusic(on && track && used.current.near ? trackUrl(track) : null, startedAt, FLOOR, far);
  usePlaceMusic(on && track && used.current.far ? trackFarUrl(track) : null, startedAt, FAR, !far);
  return { play: useSounds<ClubEffect>(on, FILES), far };
}
