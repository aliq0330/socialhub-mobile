import { Asset } from 'expo-asset';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

import type { AudioSettings } from './settingsModel.ts';
import type { MonoClip, SpatialClip } from './audioFiles.ts';
import { MONO_CLIPS, SPATIAL_CLIPS } from './audioFiles.ts';

/**
 * NIGHTFALL sound. Sounds are a bonus: every call is guarded and the game never waits for audio.
 *
 * 3D position: on the web a Web Audio HRTF panner per sound (true spatial audio). On phones expo-audio has volume and rate but no
 * pan, so every positional clip exists three times, mixed left / centre / right (tools/nightfall/build_audio.py, constant-power
 * pan); the player picks the variant from the direction to the sound and sets the volume from the distance. Sources and licences:
 * assets/nightfall/THIRD_PARTY.md (Freesound CC0).
 */
export interface Listener {
  x: number;
  y: number;
  z: number;
  /** View direction (yaw 0 looks toward -Z). */
  yaw: number;
}

export type Channel = 'effects' | 'ui' | 'ambience';

export interface SoundOut {
  /** A positional sound; `ref` = distance (m) at which it is at full volume. */
  at(clip: SpatialClip, x: number, y: number, z: number, opts?: { volume?: number; ref?: number; rate?: number }): void;
  /** A non-positional sound (your own reload, UI, announcer). */
  play(clip: MonoClip | SpatialClip, opts?: { volume?: number; channel?: Channel; rate?: number }): void;
  setListener(l: Listener): void;
  /** Rain / wind / city loops; 0 = off. */
  setAmbience(levels: { rain: number; wind: number; city: number; hum: number }): void;
  setVolumes(v: AudioSettings): void;
  dispose(): void;
}

const guard = (fn: () => void) => {
  try {
    fn();
  } catch {
    // audio is a bonus
  }
};

/** Volume at distance d for a sound that is full at `ref` metres (inverse distance with a gentle roll-off, cut at 90 m). */
export function distanceGain(d: number, ref: number): number {
  if (d <= ref) return 1;
  if (d > 90) return 0;
  return Math.min(1, ref / (ref + (d - ref) * 0.9));
}

/** Which stereo variant (0 left, 1 centre, 2 right) and a behind-the-head damping for a sound at (x, z). */
export function stereoPick(l: Listener, x: number, z: number): { v: 0 | 1 | 2; behind: number } {
  const dx = x - l.x;
  const dz = z - l.z;
  if (Math.hypot(dx, dz) < 1.5) return { v: 1, behind: 1 };
  // Right vector of the listener = (cos yaw, -sin yaw); forward = (-sin yaw, -cos yaw).
  const right = dx * Math.cos(l.yaw) - dz * Math.sin(l.yaw);
  const fwd = -dx * Math.sin(l.yaw) - dz * Math.cos(l.yaw);
  const ang = Math.atan2(right, fwd);
  const v: 0 | 1 | 2 = Math.abs(ang) < 0.5 || Math.abs(ang) > Math.PI - 0.35 ? 1 : ang > 0 ? 2 : 0;
  return { v, behind: fwd < 0 ? 0.75 : 1 };
}

const POOL: Partial<Record<SpatialClip | MonoClip, number>> = {
  fire_ak: 3,
  fire_m4: 3,
  fire_smg: 3,
  fire_glock: 2,
  fire_deagle: 2,
  fire_shotgun: 2,
  impact: 3,
  ricochet: 2,
  step_1: 2,
  step_2: 2,
  step_3: 2,
  step_4: 2,
  shell: 2,
  hit_flesh: 2,
};

// ---------------------------------------------------------------- native (expo-audio)

function nativeSound(): SoundOut {
  const pools = new Map<string, { players: AudioPlayer[]; next: number }>();
  let listener: Listener = { x: 0, y: 0, z: 0, yaw: 0 };
  let vol: AudioSettings = { master: 1, effects: 1, ambience: 1, ui: 1 };
  let disposed = false;
  guard(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
  });
  const player = (key: string, source: number, size: number): AudioPlayer | null => {
    if (disposed) return null;
    let p = pools.get(key);
    if (!p) {
      p = { players: [], next: 0 };
      pools.set(key, p);
    }
    if (p.players.length < size) {
      let created: AudioPlayer | null = null;
      guard(() => {
        created = createAudioPlayer(source);
      });
      if (created) p.players.push(created);
      return created;
    }
    const out = p.players[p.next % p.players.length] ?? null;
    p.next++;
    return out;
  };
  const fire = (pl: AudioPlayer | null, volume: number, rate = 1) => {
    if (!pl || volume <= 0.01) return;
    guard(() => {
      pl.volume = Math.min(1, volume);
      if (rate !== 1) pl.setPlaybackRate(rate);
      pl.seekTo(0).catch(() => undefined);
      pl.play();
    });
  };
  const loops: Record<string, AudioPlayer | null> = {};
  const loop = (name: MonoClip, level: number) => {
    let p = loops[name] ?? null;
    if (!p && level > 0) {
      guard(() => {
        p = createAudioPlayer(MONO_CLIPS[name]);
        p.loop = true;
      });
      loops[name] = p;
    }
    if (!p) return;
    const pl = p as AudioPlayer;
    guard(() => {
      pl.volume = level * vol.master * vol.ambience;
      if (level > 0 && !pl.playing) pl.play();
      if (level <= 0 && pl.playing) pl.pause();
    });
  };
  return {
    at(clip, x, y, z, o = {}) {
      const d = Math.hypot(x - listener.x, y - listener.y, z - listener.z);
      const g = distanceGain(d, o.ref ?? 4) * (o.volume ?? 1);
      if (g < 0.02) return;
      const { v, behind } = stereoPick(listener, x, z);
      const src = SPATIAL_CLIPS[clip][v];
      fire(player(`${clip}_${v}`, src, POOL[clip] ?? 1), g * behind * vol.master * vol.effects, o.rate);
    },
    play(clip, o = {}) {
      const src = clip in MONO_CLIPS ? MONO_CLIPS[clip as MonoClip] : SPATIAL_CLIPS[clip as SpatialClip][1];
      const ch = o.channel ?? 'effects';
      fire(player(`${clip}_m`, src, POOL[clip] ?? 1), (o.volume ?? 1) * vol.master * vol[ch], o.rate);
    },
    setListener(l) {
      listener = l;
    },
    setAmbience(a) {
      loop('rain', a.rain);
      loop('wind', a.wind);
      loop('city', a.city);
      loop('electric_hum', a.hum);
    },
    setVolumes(v) {
      vol = v;
    },
    dispose() {
      disposed = true;
      for (const p of pools.values()) for (const pl of p.players) guard(() => pl.remove());
      for (const pl of Object.values(loops)) if (pl) guard(() => pl.remove());
      pools.clear();
    },
  };
}

// ---------------------------------------------------------------- web (Web Audio, HRTF)

interface WebAudioLike {
  AudioContext?: new () => AudioContext;
  webkitAudioContext?: new () => AudioContext;
}

function webSound(): SoundOut {
  const g = globalThis as unknown as WebAudioLike;
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctor) return nativeSound();
  const ctx = new Ctor();
  const master = ctx.createGain();
  master.connect(ctx.destination);
  const buses: Record<Channel, GainNode> = { effects: ctx.createGain(), ui: ctx.createGain(), ambience: ctx.createGain() };
  for (const b of Object.values(buses)) b.connect(master);
  const buffers = new Map<number, Promise<AudioBuffer | null>>();
  const load = (module: number): Promise<AudioBuffer | null> => {
    let p = buffers.get(module);
    if (!p) {
      p = (async () => {
        try {
          const a = Asset.fromModule(module);
          await a.downloadAsync();
          const r = await fetch(a.localUri ?? a.uri);
          return await ctx.decodeAudioData(await r.arrayBuffer());
        } catch {
          return null;
        }
      })();
      buffers.set(module, p);
    }
    return p;
  };
  // Browsers start audio only after a user gesture.
  const resume = () => {
    if (ctx.state !== 'running') ctx.resume().catch(() => undefined);
  };
  const doc = (globalThis as { document?: Document }).document;
  doc?.addEventListener('pointerdown', resume);
  doc?.addEventListener('keydown', resume);
  // Preload the common sounds.
  for (const c of ['fire_ak', 'fire_m4', 'fire_glock', 'impact', 'step_1', 'step_2'] as SpatialClip[]) void load(SPATIAL_CLIPS[c][1]);
  const playBuffer = (module: number, dest: AudioNode, volume: number, rate = 1) => {
    void load(module).then((buf) => {
      if (!buf) return;
      guard(() => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        const gain = ctx.createGain();
        gain.gain.value = volume;
        src.connect(gain);
        gain.connect(dest);
        src.start();
      });
    });
  };
  const loops: Record<string, { gain: GainNode; started: boolean }> = {};
  const loop = (name: MonoClip, level: number) => {
    let l = loops[name];
    if (!l) {
      if (level <= 0) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(buses.ambience);
      l = { gain, started: false };
      loops[name] = l;
      const entry = l;
      void load(MONO_CLIPS[name]).then((buf) => {
        if (!buf) return;
        guard(() => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.connect(entry.gain);
          src.start();
          entry.started = true;
        });
      });
    }
    guard(() => l.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.3));
  };
  return {
    at(clip, x, y, z, o = {}) {
      const ref = o.ref ?? 4;
      guard(() => {
        const p = ctx.createPanner();
        p.panningModel = 'HRTF';
        p.distanceModel = 'inverse';
        p.refDistance = ref;
        p.rolloffFactor = 0.9;
        p.maxDistance = 120;
        p.positionX.value = x;
        p.positionY.value = y;
        p.positionZ.value = z;
        p.connect(buses.effects);
        playBuffer(SPATIAL_CLIPS[clip][1], p, o.volume ?? 1, o.rate);
      });
    },
    play(clip, o = {}) {
      const src = clip in MONO_CLIPS ? MONO_CLIPS[clip as MonoClip] : SPATIAL_CLIPS[clip as SpatialClip][1];
      playBuffer(src, buses[o.channel ?? 'effects'], o.volume ?? 1, o.rate);
    },
    setListener(l) {
      guard(() => {
        const L = ctx.listener;
        if (L.positionX) {
          L.positionX.value = l.x;
          L.positionY.value = l.y;
          L.positionZ.value = l.z;
          L.forwardX.value = -Math.sin(l.yaw);
          L.forwardY.value = 0;
          L.forwardZ.value = -Math.cos(l.yaw);
          L.upX.value = 0;
          L.upY.value = 1;
          L.upZ.value = 0;
        } else {
          L.setPosition(l.x, l.y, l.z);
          L.setOrientation(-Math.sin(l.yaw), 0, -Math.cos(l.yaw), 0, 1, 0);
        }
      });
    },
    setAmbience(a) {
      loop('rain', a.rain);
      loop('wind', a.wind);
      loop('city', a.city);
      loop('electric_hum', a.hum);
    },
    setVolumes(v) {
      guard(() => {
        master.gain.value = v.master;
        buses.effects.gain.value = v.effects;
        buses.ui.gain.value = v.ui;
        buses.ambience.gain.value = v.ambience;
      });
    },
    dispose() {
      doc?.removeEventListener('pointerdown', resume);
      doc?.removeEventListener('keydown', resume);
      guard(() => {
        ctx.close().catch(() => undefined);
      });
    },
  };
}

export function createSound(): SoundOut {
  return Platform.OS === 'web' ? webSound() : nativeSound();
}
