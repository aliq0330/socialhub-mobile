import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { setAppAudioMode } from '@/core/audio/mode';
import { releasePlayer } from '@/features/games/public';

/** The sound of a room, over and over, as long as there is a `url`; it rests while the app is away. Sound is a bonus: nothing waits for it and nothing fails with it. */
export function useLoop(url: string | null, level: number): void {
  useEffect(() => {
    if (!url) return undefined;
    let p: AudioPlayer | null = null;
    void setAppAudioMode({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    try {
      p = createAudioPlayer({ uri: url });
      p.loop = true;
      p.volume = level;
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
  }, [url, level]);
}
