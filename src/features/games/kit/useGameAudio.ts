import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';

import { setAppAudioMode } from '@/core/audio/mode';

import type { GameOptions } from './options';
import { releasePlayer } from './releasePlayer';

/**
 * A game's own music (one loop) and its effects. Sound is a bonus: every call is guarded and the game never waits for it. Players are made
 * when the game opens and released when it closes; an effect that may ring twice at once has two voices.
 */
export interface GameSounds<K extends string> {
  music: number;
  effects: Readonly<Record<K, number>>;
}

export interface GameAudio<K extends string> {
  /** `volume` 0..1 on top of the player's setting; `rate` changes the pitch a little so repeated sounds do not feel like a machine. */
  play(name: K, opts?: { volume?: number; rate?: number }): void;
}

const VOICES = 2;
const MUSIC_LEVEL = 0.55;

function guard(fn: () => void): void {
  try {
    fn();
  } catch {
    /* audio is a bonus */
  }
}

export function useGameAudio<K extends string>(sounds: GameSounds<K>, options: Pick<GameOptions, 'music' | 'effects'>, playing = true): GameAudio<K> {
  const music = useRef<AudioPlayer | null>(null);
  const voices = useRef(new Map<K, { players: AudioPlayer[]; next: number }>());
  const level = useRef(options);
  level.current = options;
  const on = useRef(playing);
  on.current = playing;
  const open = useRef(false);

  useEffect(() => {
    const pool = voices.current;
    open.current = true;
    guard(() => void setAppAudioMode({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {}));
    guard(() => {
      const p = createAudioPlayer(sounds.music);
      p.loop = true;
      p.volume = level.current.music * MUSIC_LEVEL;
      music.current = p;
      if (level.current.music > 0 && on.current) p.play();
    });
    const sub = AppState.addEventListener('change', (state) => {
      const p = music.current;
      if (!p) return;
      guard(() => {
        if (state === 'active' && level.current.music > 0 && on.current) p.play();
        else if (state !== 'active') p.pause();
      });
    });
    return () => {
      sub.remove();
      open.current = false;
      releasePlayer(music.current);
      music.current = null;
      for (const v of pool.values()) for (const p of v.players) releasePlayer(p);
      pool.clear();
    };
  }, [sounds]);

  useEffect(() => {
    const p = music.current;
    if (!p) return;
    guard(() => {
      p.volume = options.music * MUSIC_LEVEL;
      if (options.music > 0 && playing) p.play();
      else p.pause();
    });
  }, [options.music, playing]);

  return useMemo(
    () => ({
      play(name, opts) {
        const volume = level.current.effects * (opts?.volume ?? 1);
        // A last effect after the game closed must not make a player nobody lets go of.
        if (volume <= 0 || !open.current) return;
        guard(() => {
          let v = voices.current.get(name);
          if (!v) {
            v = { players: Array.from({ length: VOICES }, () => createAudioPlayer(sounds.effects[name])), next: 0 };
            voices.current.set(name, v);
          }
          const p = v.players[v.next]!;
          v.next = (v.next + 1) % VOICES;
          p.volume = Math.min(1, volume);
          if (opts?.rate) guard(() => { p.shouldCorrectPitch = false; p.setPlaybackRate(opts.rate!); });
          void p.seekTo(0).catch(() => {});
          p.play();
        });
      },
    }),
    [sounds],
  );
}
