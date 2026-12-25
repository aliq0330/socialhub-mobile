import { hash01 } from '../../engine/math.ts';
import type { EnvironmentKind, TrackLook } from '../../engine/tracks';

/**
 * The weather of one race: picked from the race's seed, so everybody in a race sees the same sky. It changes only what is seen
 * and heard, never the grip.
 */
export interface Weather {
  id: 'clear' | 'mist' | 'rain' | 'storm' | 'dust';
  air: 'rain' | 'dust' | 'pollen' | 'spray' | 'none';
  /** Moving clouds (0..1), darkening of the sky towards the fog (0..1). */
  veil: number;
  gloom: number;
  /** Fog density factor, share of sunlight, least wetness of the road. */
  fog: number;
  sun: number;
  wet: number;
  lightning: boolean;
}
const W = (id: Weather['id'], air: Weather['air'], veil: number, gloom: number, fog: number, sun: number, wet: number, lightning = false): Weather => ({ id, air, veil, gloom, fog, sun, wet, lightning });
const CHOICES: Readonly<Record<EnvironmentKind, readonly Weather[]>> = {
  city: [W('clear', 'none', 0.25, 0, 1, 1, 0), W('rain', 'rain', 0.7, 0.25, 1.25, 1, 0.95)],
  neo: [W('clear', 'none', 0.2, 0, 1, 1, 0), W('rain', 'rain', 0.5, 0.2, 1.2, 1, 0.95)],
  coast: [W('clear', 'spray', 0.1, 0, 1, 1, 0), W('clear', 'none', 0.3, 0, 0.9, 1, 0)],
  forest: [W('clear', 'pollen', 0.2, 0, 1, 1, 0), W('mist', 'spray', 0.45, 0.35, 1.9, 0.72, 0.3), W('rain', 'rain', 0.9, 0.62, 1.7, 0.34, 0.62)],
  canyon: [W('clear', 'dust', 0.25, 0, 1, 1, 0), W('clear', 'none', 0.45, 0, 0.9, 1, 0), W('storm', 'rain', 1, 0.5, 1.35, 0.5, 0.5, true)],
  desert: [W('clear', 'dust', 0.12, 0, 1, 1, 0), W('dust', 'dust', 0.4, 0.4, 2.1, 0.72, 0)],
};
export function weatherOf(kind: EnvironmentKind, seed: number): Weather {
  const list = CHOICES[kind];
  // The clear sky comes most often.
  const r = hash01(seed * 0.731 + 5.17);
  return r < 0.5 ? list[0]! : list[1 + Math.floor(((r - 0.5) / 0.5) * (list.length - 1))] ?? list[0]!;
}
export function underWeather(look: TrackLook, w: Weather): TrackLook {
  const day = (c: TrackLook['hemiSky'], k: number): TrackLook['hemiSky'] => (look.night ? c : [c[0] * k, c[1] * k, c[2] * k]);
  return { ...look, wet: Math.max(look.wet, w.wet), fogDensity: look.fogDensity * w.fog, sunIntensity: look.sunIntensity * w.sun, hemiSky: day(look.hemiSky, 0.55 + 0.45 * w.sun), hemiGround: day(look.hemiGround, 0.55 + 0.45 * w.sun), fog: day(look.fog, 0.62 + 0.38 * w.sun), skyHorizon: day(look.skyHorizon, 0.5 + 0.5 * w.sun) };
}
/** 0..1: a double flash every 7 to 16 seconds; the thunder follows it (`useRacingSound`). */
export function lightningAt(time: number): number {
  const slot = Math.floor(time / 11);
  const at = slot * 11 + 2 + 6 * hash01(slot * 3.7);
  const d = time - at;
  return d < 0 || d > 0.5 ? 0 : Math.max(Math.exp(-d * 14), d > 0.16 ? 0.75 * Math.exp(-(d - 0.16) * 11) : 0);
}
