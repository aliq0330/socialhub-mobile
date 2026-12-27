import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { setAppAudioMode } from '@/core/audio/mode';
import { releasePlayer } from '@/features/games/public';

/** Further off than this (seconds) and the music is put right. Less nobody hears, and every jump is a small gap. */
const DRIFT = 0.35;
const CHECK_MS = 3000;

/**
 * A track everybody in the room hears at the same second: `startedAt` is when it began (ms of this phone's clock), so whoever comes later comes in the middle.
 * `level` 0..1 is the loudness; 0 lets it rest. The player is let go of with the room, the track or the app's going away.
 */
export function usePlaceMusic(url: string | null, startedAt: number, level: number): void {
  const player = useRef<AudioPlayer | null>(null);
  const now = useRef({ startedAt, level });
  now.current = { startedAt, level };
  const wanted = level > 0 ? url : null;

  useEffect(() => {
    if (!wanted) return undefined;
    let p: AudioPlayer | null = null;
    const place = () => {
      try {
        if (!p || AppState.currentState === 'background') return;
        const at = (Date.now() - now.current.startedAt) / 1000;
        p.volume = now.current.level;
        if (at < 0 || (p.duration > 0 && at >= p.duration)) return p.pause();
        if (p.isLoaded === false) return undefined;
        if (Math.abs(p.currentTime - at) > DRIFT) void p.seekTo(at);
        if (!p.playing) p.play();
      } catch {
        /* sound is a bonus */
      }
      return undefined;
    };
    void setAppAudioMode({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    try {
      p = createAudioPlayer({ uri: wanted }, { updateInterval: 1000 });
      player.current = p;
      p.volume = now.current.level;
    } catch {
      return undefined;
    }
    // often at first, until it has loaded and stands right; then only now and then
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const again = () => {
      place();
      n += 1;
      timer = setTimeout(again, n < 12 ? 400 : CHECK_MS);
    };
    again();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') place();
      else try { p?.pause(); } catch { /* sound is a bonus */ }
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
      releasePlayer(p);
      player.current = null;
    };
  }, [wanted, startedAt]);

  useEffect(() => {
    try {
      if (player.current) player.current.volume = level;
    } catch {
      /* sound is a bonus */
    }
  }, [level]);
}
