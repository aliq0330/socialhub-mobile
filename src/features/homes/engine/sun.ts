import type { Env } from './types.ts';

export type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Daylight {
  /** Towards the sun, or the moon at night. */
  dir: RGB;
  /** Light of the sun or moon (linear). */
  sun: RGB;
  /** Colours of the sky: overhead, at the horizon, and thrown back by the ground. */
  zenith: RGB;
  horizon: RGB;
  ground: RGB;
  /** 1 in the night (stars, lamps outside), 0 by day. */
  night: number;
  /** Glow around the low sun. */
  glow: RGB;
  exposure: number;
  /** Sine of the sun's height. */
  height: number;
}

/** The light of an hour: the sun's way over the sky in late spring at a middle latitude, and the colours that go with its height. */
export function daylight(env: Env, now = new Date()): Daylight {
  const hour = env.hour < 0 ? now.getHours() + now.getMinutes() / 60 : env.hour;
  const lat = 0.72;
  const decl = 0.32;
  const h = ((hour - 13) / 12) * Math.PI;
  const s = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(h);
  const flat = Math.sqrt(Math.max(0, 1 - s * s));
  // seen from the house: south is +z (the viewer's side), east is +x in the morning
  const az = Math.atan2(-Math.cos(decl) * Math.sin(h), Math.cos(lat) * Math.sin(decl) * -1 + Math.sin(lat) * Math.cos(decl) * Math.cos(h)) + (env.north * Math.PI) / 180;
  let dir: RGB = [Math.sin(az) * flat, s, Math.cos(az) * flat];
  const day = smooth(-0.06, 0.14, s);
  const high = smooth(0.05, 0.55, s);
  const night = 1 - smooth(-0.16, 0.0, s);
  let sun = mix([5.2, 1.7, 0.42], [6.2, 5.5, 4.6], smooth(0.02, 0.42, s)).map((v) => v * smooth(-0.02, 0.1, s)) as RGB;
  let zenith = mix(mix([0.008, 0.013, 0.032], [0.13, 0.17, 0.36], smooth(-0.2, 0.05, s)), [0.2, 0.42, 0.95], high);
  let horizon = mix(mix([0.016, 0.022, 0.045], [1.05, 0.5, 0.26], smooth(-0.18, 0.05, s)), [0.78, 0.94, 1.18], smooth(0.08, 0.5, s));
  let glow = mix([0, 0, 0], [1.9, 0.72, 0.2], smooth(-0.14, 0.03, s) * (1 - high * 0.85));
  if (s < -0.04) {
    dir = [-dir[0], Math.max(0.35, -s), -dir[2]];
    const L = Math.hypot(...dir);
    dir = [dir[0] / L, dir[1] / L, dir[2] / L];
    sun = [0.055, 0.075, 0.13];
  }
  const cloud = env.sky === 'overcast' ? 1 : env.sky === 'soft' ? 0.45 : 0;
  if (cloud) {
    const grey = (zenith[0] + zenith[1] + zenith[2] + horizon[0] + horizon[1] + horizon[2]) / 6;
    sun = sun.map((v) => v * (1 - cloud * 0.93)) as RGB;
    zenith = mix(zenith, [grey * 1.15, grey * 1.2, grey * 1.3], cloud * 0.9);
    horizon = mix(horizon, [grey * 1.05, grey * 1.08, grey * 1.12], cloud * 0.9);
    glow = glow.map((v) => v * (1 - cloud * 0.9)) as RGB;
  }
  const up = Math.max(0, dir[1]);
  const ground = [0, 1, 2].map((i) => (0.16 * (sun[i]! * up * 0.32 + horizon[i]! * 0.5 + zenith[i]! * 0.5)) * [1, 1.05, 0.8][i]!) as RGB;
  return { dir, sun, zenith, horizon, ground, night, glow, exposure: 1.28 + 0.35 * (1 - day) + 0.1 * night, height: s };
}

/** Named moments for one-tap moods. */
export const MOODS = { morning: 8, noon: 13, golden: 18.4, sunset: 19.6, night: 22 } as const;
export type Mood = keyof typeof MOODS;
