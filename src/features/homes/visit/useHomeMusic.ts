import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { releasePlayer } from '@/features/games/public';
import { setAppAudioMode } from '@/core/audio/mode';

const LEVEL = 0.5;

/** The music of a home's loudspeakers, `loud` 0..1 (distance). The player is made when something plays for the first time and let go of with the home. */
export function useHomeMusic(loud: number): void {
  const player = useRef<AudioPlayer | null>(null);
  const now = useRef(loud);
  now.current = loud;
  const step = Math.round(loud * 12) / 12;

  useEffect(() => {
    try {
      if (step > 0 && !player.current) {
        void setAppAudioMode({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        player.current = createAudioPlayer(require('../../../../assets/homes/audio/evening.m4a') as number);
        player.current.loop = true;
      }
      const p = player.current;
      if (!p) return;
      p.volume = step * LEVEL;
      if (step > 0) p.play();
      else p.pause();
    } catch {
      /* sound is a bonus */
    }
  }, [step]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      try {
        if (s !== 'active') player.current?.pause();
        else if (now.current > 0) player.current?.play();
      } catch {
        /* sound is a bonus */
      }
    });
    return () => {
      sub.remove();
      releasePlayer(player.current);
      player.current = null;
    };
  }, []);
}
