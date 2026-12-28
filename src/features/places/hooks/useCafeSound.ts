import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { setAppAudioMode } from '@/core/audio/mode';
import { releasePlayer } from '@/features/games/public';

import { CAFE_AMBIENCE, cafeSongAt, cafeSongUrl } from '../engine/cafeMusic';

import { usePlaceMusic } from './usePlaceMusic';

const EFFECTS = {
  cup: require('../../../../assets/venues/sounds/cup.m4a') as number,
  steam: require('../../../../assets/venues/sounds/espresso.m4a') as number,
  bell: require('../../../../assets/venues/sounds/bell.m4a') as number,
};
export type CafeEffect = keyof typeof EFFECTS;
const LOUD: Readonly<Record<CafeEffect, number>> = { cup: 0.5, steam: 0.22, bell: 0.3 };
const MUSIC = 0.16;
const MURMUR = 0.2;

/** Soft music, the murmur of the room and the sounds of the bar, as long as `on`. Sound is a bonus: nothing waits for it and nothing fails with it. */
export function useCafeSound(on: boolean): (name: CafeEffect) => void {
  const [song, setSong] = useState(() => cafeSongAt(Date.now()));
  useEffect(() => {
    if (!on) return undefined;
    const now = cafeSongAt(Date.now());
    if (now.id !== song.id || Math.abs(now.startedAt - song.startedAt) > 1500) setSong(now);
    const id = setTimeout(() => setSong(cafeSongAt(Date.now() + 50)), Math.max(500, now.endsAt - Date.now()));
    return () => clearTimeout(id);
  }, [on, song]);
  usePlaceMusic(on ? cafeSongUrl(song.id) : null, song.startedAt, MUSIC);

  useEffect(() => {
    if (!on) return undefined;
    let p: AudioPlayer | null = null;
    try {
      p = createAudioPlayer({ uri: CAFE_AMBIENCE.url });
      p.loop = true;
      p.volume = MURMUR;
      p.play();
    } catch {
      /* sound is a bonus */
    }
    const sub = AppState.addEventListener('change', (s) => {
      try {
        if (s === 'active') p?.play();
        else p?.pause();
      } catch {
        /* sound is a bonus */
      }
    });
    return () => {
      sub.remove();
      releasePlayer(p);
    };
  }, [on]);

  const players = useRef(new Map<CafeEffect, AudioPlayer>());
  const live = useRef(on);
  live.current = on;
  useEffect(() => {
    const all = players.current;
    return () => {
      for (const p of all.values()) releasePlayer(p);
      all.clear();
    };
  }, []);
  return useCallback((name) => {
    if (!live.current) return;
    try {
      let p = players.current.get(name);
      if (!p) {
        void setAppAudioMode({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
        p = createAudioPlayer(EFFECTS[name]);
        p.volume = LOUD[name];
        players.current.set(name, p);
      } else {
        void p.seekTo(0);
      }
      p.play();
    } catch {
      /* sound is a bonus */
    }
  }, []);
}
