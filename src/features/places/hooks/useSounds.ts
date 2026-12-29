import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef } from 'react';

import { setAppAudioMode } from '@/core/audio/mode';
import { releasePlayer } from '@/features/games/public';

/** Short sounds of a venue (a cup, a shaker), each with its loudness: `files[name]` is [file, 0..1]. Made when they are first heard; nothing waits for them and nothing fails with them. */
export function useSounds<T extends string>(on: boolean, files: Readonly<Record<T, readonly [number, number]>>): (name: T, share?: number) => void {
  const players = useRef(new Map<T, AudioPlayer>());
  const live = useRef(on);
  live.current = on;
  useEffect(() => {
    const all = players.current;
    return () => {
      for (const p of all.values()) releasePlayer(p);
      all.clear();
    };
  }, []);
  return useCallback((name, share = 1) => {
    if (!live.current) return;
    try {
      const [file, loud] = files[name];
      let p = players.current.get(name);
      if (!p) {
        void setAppAudioMode({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
        p = createAudioPlayer(file);
        players.current.set(name, p);
      } else {
        void p.seekTo(0);
      }
      p.volume = loud * share;
      p.play();
    } catch {
      /* sound is a bonus */
    }
  }, [files]);
}
