import { useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';

import { GAME_PLAYER } from '../../../kit/voices';
import { impactVolume, mixSound, SILENT, type SoundMix, type SoundSample } from './mix';

/**
 * Race sounds: engine (four recorded layers blended by the revs, `mix.ts`), gear shifts, tyres, wind, nitro and hits. Sounds are a bonus: every audio call is
 * guarded, and the race never waits for or depends on them. The stage calls `sample` every frame; one loop per frame gets a new level,
 * and only when it changed (each call crosses to native code).
 *
 * All made by `tools/racing/make_sounds.py` (the engine from a CC0 recording,
 * src/features/games/games/racing/assets/THIRD_PARTY.md). AAC (.m4a): plays on iOS, Android and the web.
 */
export interface RacingSoundSink {
  sample(s: SoundSample): void;
  /** A hit at this impact speed (m/s). */
  impact(speed: number): void;
  /** Stops every sound now (pause, results, leaving). */
  silence(): void;
}

/**
 * Every call waits for the phone's audio system on the game's own thread: one loop per frame at most, each at most ten times a second and
 * only for a change one can hear. A loop that is silent for a moment keeps running unheard: starting and stopping costs more than playing.
 */
const LOOP_EVERY_MS = 100;
const RATE_STEP = 0.012;
const VOLUME_STEP = 0.02;
const REST_AFTER_MS = 2500;
const IMPACT_GAP_MS = 150;

function guard(fn: () => void): void {
  try {
    fn();
  } catch {
    /* audio is a bonus; the race never depends on it */
  }
}

interface Loop {
  player: AudioPlayer;
  on: boolean;
  volume: number;
  rate: number;
  /** When it was last told something, and since when it is silent. */
  at: number;
  quiet: number;
}
const loopOf = (player: AudioPlayer): Loop => ({ player, on: false, volume: 0, rate: 1, at: 0, quiet: 0 });

/** Tells a loop its new level; true when the phone had to be asked. `now` 0: at once, whatever was said before. */
function setLoop(loop: Loop, volume: number, rate: number, now: number): boolean {
  if (volume > 0) loop.quiet = 0;
  else if (!loop.quiet) loop.quiet = now || 1;
  const rest = loop.on && volume <= 0 && (now === 0 || now - loop.quiet > REST_AFTER_MS);
  const start = !loop.on && volume > 0;
  const louder = Math.abs(volume - loop.volume) > VOLUME_STEP || (volume <= 0 && loop.volume > 0);
  const faster = volume > 0 && Math.abs(rate - loop.rate) > RATE_STEP;
  if (!rest && !start && !louder && !faster) return false;
  if (now && !start && now - loop.at < LOOP_EVERY_MS) return false;
  loop.at = now;
  guard(() => {
    if (faster) {
      loop.rate = rate;
      loop.player.setPlaybackRate(rate);
    }
    if (louder) {
      loop.volume = volume;
      loop.player.volume = volume;
    }
    if (start) {
      loop.on = true;
      loop.player.play();
    } else if (rest) {
      loop.on = false;
      loop.player.pause();
    }
  });
  return true;
}

export function useRacingSound(enabled: boolean): RacingSoundSink {
  const idle = useAudioPlayer(require('../assets/sounds/engine_idle.m4a'), GAME_PLAYER);
  const low = useAudioPlayer(require('../assets/sounds/engine_low.m4a'), GAME_PLAYER);
  const mid = useAudioPlayer(require('../assets/sounds/engine_mid.m4a'), GAME_PLAYER);
  const high = useAudioPlayer(require('../assets/sounds/engine_high.m4a'), GAME_PLAYER);
  const motor = useAudioPlayer(require('../assets/sounds/motor_ev.m4a'), GAME_PLAYER);
  const skid = useAudioPlayer(require('../assets/sounds/skid.m4a'), GAME_PLAYER);
  const wind = useAudioPlayer(require('../assets/sounds/wind.m4a'), GAME_PLAYER);
  const nitro = useAudioPlayer(require('../assets/sounds/nitro.m4a'), GAME_PLAYER);
  const nitroStart = useAudioPlayer(require('../assets/sounds/nitro_start.m4a'), GAME_PLAYER);
  const shift = useAudioPlayer(require('../assets/sounds/shift.m4a'), GAME_PLAYER);
  const hit = useAudioPlayer(require('../assets/sounds/impact.m4a'), GAME_PLAYER);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const sink = useMemo(() => {
    const engine = [idle, low, mid, high].map(loopOf);
    const loops = { motor: loopOf(motor), skid: loopOf(skid), wind: loopOf(wind), nitro: loopOf(nitro) };
    const all = [...engine, ...Object.values(loops)];
    let sent: SoundMix = SILENT;
    let turn = 0;
    let lastHit = 0;
    let lastShift = 0;
    for (const l of all) {
      guard(() => {
        l.player.loop = true;
        l.player.volume = 0;
        // The engine changes pitch with its rate (no pitch correction: a faster engine sounds higher).
        l.player.shouldCorrectPitch = false;
      });
    }
    const once = (player: AudioPlayer, volume: number) =>
      guard(() => {
        player.volume = volume;
        void player.seekTo(0).catch(() => {});
        player.play();
      });
    const level = (m: SoundMix, i: number): { volume: number; rate: number } =>
      i < engine.length ? m.engine[i]! : i === engine.length ? m.motor : { volume: [m.skidVolume, m.windVolume, m.nitroVolume][i - engine.length - 1]!, rate: 1 };
    /** Everything at once (silence). */
    const apply = (m: SoundMix) => {
      sent = m;
      all.forEach((l, i) => setLoop(l, level(m, i).volume, level(m, i).rate, 0));
    };
    return {
      sample(s: SoundSample) {
        const m = enabledRef.current ? mixSound(s) : SILENT;
        const now = Date.now();
        if (m.nitroVolume > 0 && sent.nitroVolume <= 0) once(nitroStart, 0.85);
        if (m !== SILENT && sent !== SILENT && m.gear > sent.gear && m.motor.volume <= 0 && s.throttle > 0 && now - lastShift > 500) {
          lastShift = now;
          once(shift, 0.5);
        }
        if (m === SILENT) {
          if (sent !== SILENT) apply(SILENT);
          return;
        }
        sent = m;
        for (let i = 0; i < all.length; i++) {
          const k = (turn + i) % all.length;
          const l = level(m, k);
          if (!setLoop(all[k]!, l.volume, l.rate, now)) continue;
          turn = k + 1;
          break;
        }
      },
      impact(speed: number) {
        const v = impactVolume(speed);
        const now = Date.now();
        if (!enabledRef.current || v <= 0 || now - lastHit < IMPACT_GAP_MS) return;
        lastHit = now;
        once(hit, v);
      },
      silence() {
        apply(SILENT);
      },
    } satisfies RacingSoundSink;
  }, [idle, low, mid, high, motor, skid, wind, nitro, nitroStart, shift, hit]);

  // Turning sound off in the menu silences at once (the next sample would too, but a paused race sends none).
  useEffect(() => {
    if (!enabled) sink.silence();
  }, [enabled, sink]);
  // In the background nothing draws and nothing samples: the loops would keep droning (Expo Go may play audio in the background).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') sink.silence();
    });
    return () => {
      sub.remove();
      sink.silence();
    };
  }, [sink]);
  return sink;
}
