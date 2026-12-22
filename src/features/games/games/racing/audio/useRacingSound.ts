import { useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';

import { impactVolume, mixChanged, mixSound, SILENT, type SoundMix, type SoundSample } from './mix';

/**
 * Race sounds: engine (four recorded layers blended by the revs, `mix.ts`), gear shifts, tyres, wind, nitro and hits. Sounds are a bonus: every audio call is
 * guarded, and the race never waits for or depends on them. The stage calls `sample` every frame; the players get a new level
 * at most 8 times a second and only when it changed (each call crosses to native code).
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

/** Every call waits for the phone's audio system on the game's own thread: at most eight rounds a second, and only for a change one can hear. */
const SEND_EVERY_MS = 120;
const RATE_STEP = 0.02;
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
}
const loopOf = (player: AudioPlayer): Loop => ({ player, on: false, volume: -1, rate: 1 });

function setLoop(loop: Loop, volume: number, rate = 1): void {
  guard(() => {
    if (volume > 0 && (Math.abs(rate - loop.rate) > RATE_STEP || !loop.on)) {
      loop.rate = rate;
      loop.player.setPlaybackRate(rate);
    }
    if (Math.abs(volume - loop.volume) > 0.02 || (volume <= 0 && loop.volume > 0)) {
      loop.volume = volume;
      loop.player.volume = volume;
    }
    if (volume > 0 && !loop.on) {
      loop.on = true;
      loop.player.play();
    } else if (volume <= 0 && loop.on) {
      loop.on = false;
      loop.player.pause();
    }
  });
}

export function useRacingSound(enabled: boolean): RacingSoundSink {
  const idle = useAudioPlayer(require('../assets/sounds/engine_idle.m4a'));
  const low = useAudioPlayer(require('../assets/sounds/engine_low.m4a'));
  const mid = useAudioPlayer(require('../assets/sounds/engine_mid.m4a'));
  const high = useAudioPlayer(require('../assets/sounds/engine_high.m4a'));
  const motor = useAudioPlayer(require('../assets/sounds/motor_ev.m4a'));
  const skid = useAudioPlayer(require('../assets/sounds/skid.m4a'));
  const wind = useAudioPlayer(require('../assets/sounds/wind.m4a'));
  const nitro = useAudioPlayer(require('../assets/sounds/nitro.m4a'));
  const nitroStart = useAudioPlayer(require('../assets/sounds/nitro_start.m4a'));
  const shift = useAudioPlayer(require('../assets/sounds/shift.m4a'));
  const hit = useAudioPlayer(require('../assets/sounds/impact.m4a'));
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const sink = useMemo(() => {
    const engine = [idle, low, mid, high].map(loopOf);
    const loops = { motor: loopOf(motor), skid: loopOf(skid), wind: loopOf(wind), nitro: loopOf(nitro) };
    let sent: SoundMix = SILENT;
    let sentAt = 0;
    let lastHit = 0;
    let lastShift = 0;
    for (const l of [...engine, ...Object.values(loops)]) {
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
    const apply = (m: SoundMix) => {
      sent = m;
      engine.forEach((l, i) => setLoop(l, m.engine[i]!.volume, m.engine[i]!.rate));
      setLoop(loops.motor, m.motor.volume, m.motor.rate);
      setLoop(loops.skid, m.skidVolume);
      setLoop(loops.wind, m.windVolume);
      setLoop(loops.nitro, m.nitroVolume);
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
        const switching = (m === SILENT) !== (sent === SILENT) || m.nitroVolume > 0 !== sent.nitroVolume > 0 || m.gear !== sent.gear;
        if (!switching && (now - sentAt < SEND_EVERY_MS || !mixChanged(sent, m))) return;
        sentAt = now;
        apply(m);
      },
      impact(speed: number) {
        const v = impactVolume(speed);
        const now = Date.now();
        if (!enabledRef.current || v <= 0 || now - lastHit < IMPACT_GAP_MS) return;
        lastHit = now;
        once(hit, v);
      },
      silence() {
        sentAt = Date.now();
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
