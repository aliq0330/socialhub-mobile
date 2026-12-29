import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef } from 'react';

import { setAppAudioMode } from '@/core/audio/mode';
import { releasePlayer } from '@/features/games/public';

const FILES = { owl: require('../../../../assets/street/sounds/owl.m4a') as number, sparrow: require('../../../../assets/street/sounds/sparrow.m4a') as number } as const;

/** What an animal of the street says when it is touched. Silent when the phone is on silent; it never stops the music somebody listens to. */
export function useAnimalSound(which: keyof typeof FILES): () => void {
  const player = useRef<AudioPlayer | null>(null);
  useEffect(() => () => { releasePlayer(player.current); player.current = null; }, []);
  return useCallback(() => {
    try {
      if (player.current) void player.current.seekTo(0);
      else {
        void setAppAudioMode({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
        player.current = createAudioPlayer(FILES[which]);
      }
      player.current.volume = 0.5;
      player.current.play();
    } catch {
      /* sound is a bonus */
    }
  }, [which]);
}
