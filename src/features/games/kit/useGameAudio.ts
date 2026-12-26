import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';

import { setAppAudioMode } from '@/core/audio/mode';

import type { GameOptions } from './options';
import { releasePlayer } from './releasePlayer';
import { createVoiceDesk, GAME_PLAYER } from './voices';

/**
 * A game's own music (one loop) and its effects. Sound is a bonus: every call is guarded and the game never waits for it. Players are made one
 * after the other when the game opens (a player made at its first sound stops a running 3D game) and released when it closes; an effect that rang once gets a
 * second voice. Effects go over the desk of `voices.ts`: at most two per picture, the louder first.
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
/** Between two new players. */
const MAKE_MS = 40;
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
  const desk = useMemo(() => createVoiceDesk(), []);
  const jobs = useRef<K[]>([]);
  const making = useRef<ReturnType<typeof setInterval> | null>(null);
  const frame = useRef<number | null>(null);

  /** Makes what is still wanted, one player at a time. */
  const make = useCallback(() => {
    if (making.current !== null || !open.current) return;
    making.current = setInterval(() => {
      const name = jobs.current.shift();
      if (name === undefined) { clearInterval(making.current!); making.current = null; return; }
      guard(() => {
        const v = voices.current.get(name) ?? { players: [], next: 0 };
        voices.current.set(name, v);
        if (v.players.length >= VOICES) return;
        const p = createAudioPlayer(sounds.effects[name], GAME_PLAYER);
        guard(() => { p.shouldCorrectPitch = false; });
        v.players.push(p);
      });
    }, MAKE_MS);
  }, [sounds]);

  useEffect(() => {
    const pool = voices.current;
    open.current = true;
    guard(() => void setAppAudioMode({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {}));
    guard(() => {
      const p = createAudioPlayer(sounds.music, GAME_PLAYER);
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
      if (making.current !== null) clearInterval(making.current);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      making.current = null; frame.current = null; jobs.current = [];
      desk.clear();
      releasePlayer(music.current);
      music.current = null;
      for (const v of pool.values()) for (const p of v.players) releasePlayer(p);
      pool.clear();
    };
  }, [sounds, desk]);

  const heard = options.effects > 0;
  useEffect(() => {
    if (!heard) return;
    for (const name of Object.keys(sounds.effects) as K[]) if (!voices.current.has(name) && !jobs.current.includes(name)) jobs.current.push(name);
    make();
  }, [sounds, heard, make]);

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
        const free = () => {
          const v = voices.current.get(name);
          if (!v?.players.length) return null;
          v.next = (v.next + 1) % v.players.length;
          if (v.players.length < VOICES && !jobs.current.includes(name)) { jobs.current.push(name); make(); }
          return v.players[v.next]!;
        };
        desk.ask(name, free, volume, opts?.rate ?? 1, volume, performance.now());
        const run = () => { frame.current = desk.run(performance.now()) > 0 ? requestAnimationFrame(run) : null; };
        frame.current ??= requestAnimationFrame(run);
      },
    }),
    [desk, make],
  );
}
