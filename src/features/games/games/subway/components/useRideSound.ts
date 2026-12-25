import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';

import { setAppAudioMode } from '@/core/audio/mode';

import { feel, type Feel } from '../../../kit/feel';
import type { GameOptions } from '../../../kit/options';
import { releasePlayer } from '../../../kit/releasePlayer';
import { createVoiceDesk, GAME_PLAYER } from '../../../kit/voices';
import type { CourseId } from '../engine/rules';
import type { Run } from '../engine/sim';
import type { RideSound } from './SubwayGame';

/** Every world has its own music, and all of it was made for this game (`tools/games/music.py`, `tools/games/effects.py`). */
const MUSIC: Readonly<Record<CourseId, number>> = {
  reef: require('../../../../../../assets/games/audio/wind_reef.m4a') as number,
  canyon: require('../../../../../../assets/games/audio/wind_canyon.m4a') as number,
  bosphorus: require('../../../../../../assets/games/audio/wind_bosphorus.m4a') as number,
  glacier: require('../../../../../../assets/games/audio/wind_glacier.m4a') as number,
  volcano: require('../../../../../../assets/games/audio/wind_volcano.m4a') as number,
};
const EFFECTS = {
  jump: require('../../../../../../assets/games/audio/fx_wind_jump.m4a') as number,
  land: require('../../../../../../assets/games/audio/fx_wind_land.m4a') as number,
  near: require('../../../../../../assets/games/audio/fx_wind_near.m4a') as number,
  bead: require('../../../../../../assets/games/audio/fx_wind_bead.m4a') as number,
  turbo: require('../../../../../../assets/games/audio/fx_wind_turbo.m4a') as number,
  fall: require('../../../../../../assets/games/audio/fx_wind_fall.m4a') as number,
  back: require('../../../../../../assets/games/audio/fx_wind_back.m4a') as number,
  rail: require('../../../../../../assets/games/audio/fx_wind_rail.m4a') as number,
  flip: require('../../../../../../assets/games/audio/fx_wind_flip.m4a') as number,
  count: require('../../../../../../assets/games/audio/fx_wind_count.m4a') as number,
  go: require('../../../../../../assets/games/audio/fx_wind_go.m4a') as number,
  finish: require('../../../../../../assets/games/audio/fx_wind_finish.m4a') as number,
} as const;
type Effect = keyof typeof EFFECTS;
/** Two of the same can ring at once. */
const VOICES: Partial<Record<Effect, number>> = { bead: 3, near: 2, jump: 2 };
const LOUD: Partial<Record<Effect, number>> = { bead: 0.5, near: 0.45, land: 0.6, jump: 0.7 };
const MUSIC_LEVEL = 0.55;

const WHAT: Partial<Record<RideSound, { effect: Effect; rank: number; feel?: Feel }>> = {
  jump: { effect: 'jump', rank: 3, feel: 'tap' }, land: { effect: 'land', rank: 1 }, near: { effect: 'near', rank: 1 }, spark: { effect: 'bead', rank: 2 }, pad: { effect: 'turbo', rank: 4, feel: 'hit' }, turbo: { effect: 'turbo', rank: 4, feel: 'hit' },
  fall: { effect: 'fall', rank: 5, feel: 'bad' }, back: { effect: 'back', rank: 3 }, catch: { effect: 'rail', rank: 4, feel: 'hit' }, release: { effect: 'jump', rank: 2 }, flip: { effect: 'flip', rank: 3, feel: 'tap' },
  count: { effect: 'count', rank: 5, feel: 'tap' }, go: { effect: 'go', rank: 5, feel: 'hit' }, finish: { effect: 'finish', rank: 6, feel: 'good' },
};

function guard(fn: () => void): void {
  try {
    fn();
  } catch {
    /* sound is a bonus */
  }
}

export interface RideSoundHandle {
  tell(sound: RideSound, run: Run): void;
  frame(now: number): void;
}

/** The sounds of a ride. Players are made a few at a time when the game opens and let go of when it closes; the music follows the course. */
export function useRideSound(course: CourseId, options: Pick<GameOptions, 'music' | 'effects' | 'haptics'>, playing: boolean): RideSoundHandle {
  const live = useRef({ options, playing });
  live.current = { options, playing };
  const pools = useRef(new Map<Effect, { players: AudioPlayer[]; next: number }>());
  const music = useRef<AudioPlayer | null>(null);
  const desk = useMemo(() => createVoiceDesk(), []);
  const beads = useRef({ at: -9, n: 0 });

  useEffect(() => {
    const all = pools.current;
    guard(() => void setAppAudioMode({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {}));
    const jobs = (Object.keys(EFFECTS) as Effect[]).flatMap((e) => Array.from({ length: VOICES[e] ?? 1 }, () => e));
    const making = setInterval(() => {
      const e = jobs.shift();
      if (!e) { clearInterval(making); return; }
      guard(() => {
        const pool = all.get(e) ?? { players: [], next: 0 };
        all.set(e, pool);
        pool.players.push(createAudioPlayer(EFFECTS[e], GAME_PLAYER));
      });
    }, 30);
    return () => {
      clearInterval(making);
      desk.clear();
      for (const p of all.values()) p.players.forEach(releasePlayer);
      all.clear();
    };
  }, [desk]);

  // Another world, other music.
  useEffect(() => {
    let p: AudioPlayer | null = null;
    guard(() => {
      p = createAudioPlayer(MUSIC[course], GAME_PLAYER);
      p.loop = true;
      p.volume = live.current.options.music * MUSIC_LEVEL;
      if (live.current.options.music > 0 && live.current.playing) p.play();
    });
    music.current = p;
    return () => {
      releasePlayer(p);
      if (music.current === p) music.current = null;
    };
  }, [course]);

  const sync = useCallback((awake: boolean) => {
    const p = music.current;
    if (!p) return;
    const { options: o, playing: on } = live.current;
    guard(() => {
      p.volume = o.music * MUSIC_LEVEL;
      if (awake && on && o.music > 0) p.play();
      else p.pause();
    });
  }, []);
  useEffect(() => sync(AppState.currentState !== 'background'), [sync, options.music, playing]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => sync(s === 'active'));
    return () => sub.remove();
  }, [sync]);

  return useMemo<RideSoundHandle>(() => ({
    tell(sound, run) {
      const w = WHAT[sound];
      if (!w) return;
      const { options: o } = live.current;
      if (w.feel) feel(w.feel, o.haptics);
      if (o.effects <= 0) return;
      let rate = 1;
      if (sound === 'spark') {
        // Beads one after the other climb a scale.
        beads.current.n = run.time - beads.current.at < 0.7 ? Math.min(7, beads.current.n + 1) : 0;
        beads.current.at = run.time;
        rate = [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888, 2][beads.current.n]!;
      }
      const voice = () => {
        const pool = pools.current.get(w.effect);
        if (!pool?.players.length) return null;
        pool.next = (pool.next + 1) % pool.players.length;
        return pool.players[pool.next]!;
      };
      desk.ask(`${w.effect}${rate}`, voice, o.effects * (LOUD[w.effect] ?? 0.85), rate, w.rank, performance.now());
    },
    frame: () => desk.run(performance.now()),
  }), [desk]);
}
