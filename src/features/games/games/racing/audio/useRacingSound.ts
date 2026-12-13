import { useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';

import { impactVolume, mixChanged, mixSound, SILENT, type SoundMix, type SoundSample } from './mix';

/**
 * Race sounds: engine (pitch follows the revs, `mix.ts`), tyre skid, nitro and hits. Sounds are a bonus: every audio call is
 * guarded, and the race never waits for or depends on them. The stage calls `sample` every frame; the players get a new level
 * at most 15 times a second and only when it changed (each call crosses to native code).
 *
 * Sources: engine, skid and impact from Kenney "Starter Kit Racing" (CC0), nitro made by `tools/racing/make_nitro_sound.py`
 * (src/features/games/games/racing/assets/THIRD_PARTY.md). AAC (.m4a), because iOS cannot play the original Ogg files.
 */
export interface RacingSoundSink {
  sample(s: SoundSample): void;
  /** A hit at this impact speed (m/s). */
  impact(speed: number): void;
  /** Stops every sound now (pause, results, leaving). */
  silence(): void;
}

const SEND_EVERY_MS = 66;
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
}

function setLoop(loop: Loop, volume: number): void {
  guard(() => {
    loop.player.volume = volume;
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
  const engine = useAudioPlayer(require('../assets/sounds/engine.m4a'));
  const skid = useAudioPlayer(require('../assets/sounds/skid.m4a'));
  const nitro = useAudioPlayer(require('../assets/sounds/nitro.m4a'));
  const hit = useAudioPlayer(require('../assets/sounds/impact.m4a'));
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const sink = useMemo(() => {
    const loops = { engine: { player: engine, on: false }, skid: { player: skid, on: false }, nitro: { player: nitro, on: false } };
    let sent: SoundMix = SILENT;
    let sentAt = 0;
    let lastHit = 0;
    for (const l of Object.values(loops)) {
      guard(() => {
        l.player.loop = true;
        l.player.volume = 0;
      });
    }
    // The engine changes pitch with its rate (no pitch correction: a faster engine sounds higher).
    guard(() => {
      engine.shouldCorrectPitch = false;
    });
    const apply = (m: SoundMix) => {
      sent = m;
      guard(() => engine.setPlaybackRate(m.engineRate));
      setLoop(loops.engine, m.engineVolume);
      setLoop(loops.skid, m.skidVolume);
      setLoop(loops.nitro, m.nitroVolume);
    };
    return {
      sample(s: SoundSample) {
        const m = enabledRef.current ? mixSound(s) : SILENT;
        const now = Date.now();
        const switching = (m.engineVolume > 0) !== (sent.engineVolume > 0) || (m.nitroVolume > 0) !== (sent.nitroVolume > 0);
        if (!switching && (now - sentAt < SEND_EVERY_MS || !mixChanged(sent, m))) return;
        sentAt = now;
        apply(m);
      },
      impact(speed: number) {
        const v = impactVolume(speed);
        const now = Date.now();
        if (!enabledRef.current || v <= 0 || now - lastHit < IMPACT_GAP_MS) return;
        lastHit = now;
        guard(() => {
          hit.volume = v;
          void hit.seekTo(0).catch(() => {});
          hit.play();
        });
      },
      silence() {
        sentAt = Date.now();
        apply(SILENT);
      },
    } satisfies RacingSoundSink;
  }, [engine, skid, nitro, hit]);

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
