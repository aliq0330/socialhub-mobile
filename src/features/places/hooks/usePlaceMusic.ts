import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { setAppAudioMode } from '@/core/audio/mode';
import { releasePlayer } from '@/features/games/public';

/** Further off than this (seconds) and the music is put right. Less nobody hears, and every jump is a small gap. */
const DRIFT = 0.35;
const CHECK_MS = 3000;
/** How long the loudness takes to its new value (ms), in steps. */
const FADE = 700;
const FADE_STEP = 50;

/**
 * A track everybody in the room hears at the same second: `startedAt` is when it began (ms of this phone's clock), so whoever comes later comes in the middle.
 * `level` 0..1 is the loudness; 0 lets it rest. `quiet` fades it out and keeps it ready (the club's other file of the same track plays). The player is let go of with the room, the track or the app's going away.
 */
export function usePlaceMusic(url: string | null, startedAt: number, level: number, quiet = false): void {
  const player = useRef<AudioPlayer | null>(null);
  const goal = quiet ? 0 : level;
  const now = useRef({ startedAt, goal });
  now.current = { startedAt, goal };
  /** The loudness now, on its way to the goal. */
  const heard = useRef(goal);
  const place = useRef<() => void>(() => undefined);
  const wanted = level > 0 ? url : null;

  useEffect(() => {
    if (!wanted) return undefined;
    let p: AudioPlayer | null = null;
    heard.current = now.current.goal;
    const put = () => {
      try {
        if (!p || AppState.currentState === 'background') return;
        const at = (Date.now() - now.current.startedAt) / 1000;
        p.volume = heard.current;
        if (heard.current === 0 && now.current.goal === 0) return p.pause();
        if (at < 0 || (p.duration > 0 && at >= p.duration)) return p.pause();
        if (p.isLoaded === false) return undefined;
        if (Math.abs(p.currentTime - at) > DRIFT) void p.seekTo(at);
        if (!p.playing) p.play();
      } catch {
        /* sound is a bonus */
      }
      return undefined;
    };
    place.current = put;
    void setAppAudioMode({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    try {
      p = createAudioPlayer({ uri: wanted }, { updateInterval: 1000 });
      player.current = p;
      p.volume = heard.current;
    } catch {
      return undefined;
    }
    // often at first, until it has loaded and stands right; then only now and then
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const again = () => {
      put();
      n += 1;
      timer = setTimeout(again, n < 12 ? 400 : CHECK_MS);
    };
    again();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') put();
      else try { p?.pause(); } catch { /* sound is a bonus */ }
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
      releasePlayer(p);
      player.current = null;
      place.current = () => undefined;
    };
  }, [wanted, startedAt]);

  useEffect(() => {
    if (heard.current === goal) return undefined;
    const step = (Math.abs(goal - heard.current) * FADE_STEP) / FADE;
    if (heard.current === 0) heard.current = 1e-3; // it has to run before it can be heard
    place.current();
    const id = setInterval(() => {
      const d = goal - heard.current;
      heard.current = Math.abs(d) <= step ? goal : heard.current + Math.sign(d) * step;
      try {
        if (player.current) player.current.volume = heard.current;
      } catch {
        /* sound is a bonus */
      }
      if (heard.current !== goal) return;
      clearInterval(id);
      place.current(); // silent now: it rests
    }, FADE_STEP);
    return () => clearInterval(id);
  }, [goal]);
}
