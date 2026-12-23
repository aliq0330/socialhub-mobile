import type { CourseId } from '../engine/rules.ts';

/** The light, the air and the road of every world. Colours are 0xRRGGBB; numbers above 1 in `gain` fields glow. Pure data. */
export interface Theme {
  sky: { top: number; mid: number; low: number; deep: number };
  sun: { dir: readonly [number, number, number]; color: number; gain: number };
  /** Light from the sky, from the ground, and along the outlines. */
  ambient: { sky: number; ground: number; gain: number };
  rim: { color: number; gain: number };
  /** Per metre; bigger = thicker air. */
  fog: number;
  exposure: number;
  deck: { base: number; panel: number; line: number; pulse: number; gloss: number };
  /** Colour of everything that hurts, and of the rail of light. */
  danger: number;
  rail: number;
  air: 'bubbles' | 'dust' | 'rain' | 'snow' | 'embers';
}

export const THEMES: Readonly<Record<CourseId, Theme>> = {
  reef: {
    sky: { top: 0x58d6e6, mid: 0x1687b0, low: 0x0b5a88, deep: 0x04283f },
    sun: { dir: [0.25, 0.86, -0.44], color: 0xc8fff2, gain: 0.92 },
    ambient: { sky: 0x3fb4d0, ground: 0x0e3a62, gain: 0.66 },
    rim: { color: 0x7ff0ff, gain: 0.34 },
    fog: 0.0037,
    exposure: 1.0,
    deck: { base: 0x0d3550, panel: 0x14627c, line: 0x3ff0dc, pulse: 0xffc65a, gloss: 0.55 },
    danger: 0xff2f55,
    rail: 0xffc23c,
    air: 'bubbles',
  },
  canyon: {
    sky: { top: 0x2f5fb0, mid: 0xe07a52, low: 0xffb066, deep: 0x8a4630 },
    sun: { dir: [-0.36, 0.23, -0.9], color: 0xffb060, gain: 1.55 },
    ambient: { sky: 0x9fb4e8, ground: 0xa85a3a, gain: 0.55 },
    rim: { color: 0xffc27a, gain: 0.34 },
    fog: 0.00165,
    exposure: 1.0,
    deck: { base: 0x3a2a30, panel: 0x6b4438, line: 0xffc24a, pulse: 0x5cf2ff, gloss: 0.5 },
    danger: 0xff3b30,
    rail: 0x55eaff,
    air: 'dust',
  },
  bosphorus: {
    sky: { top: 0x070a24, mid: 0x1c1b52, low: 0x74317f, deep: 0x0a0d24 },
    sun: { dir: [0.42, 0.42, -0.8], color: 0xb8caff, gain: 0.7 },
    ambient: { sky: 0x5a66c8, ground: 0x4a2a78, gain: 0.6 },
    rim: { color: 0xff6fd8, gain: 0.34 },
    fog: 0.0019,
    exposure: 1.15,
    deck: { base: 0x0c0e1d, panel: 0x171a34, line: 0x28e4ff, pulse: 0xff2fb4, gloss: 0.95 },
    danger: 0xff2f55,
    rail: 0xff5ce0,
    air: 'rain',
  },
  glacier: {
    sky: { top: 0x030a22, mid: 0x0a2a58, low: 0x2f7fae, deep: 0x0c2c4c },
    sun: { dir: [-0.5, 0.36, -0.79], color: 0xa8d4ff, gain: 0.78 },
    ambient: { sky: 0x4a86d0, ground: 0x2a4f94, gain: 0.55 },
    rim: { color: 0x74ffd0, gain: 0.4 },
    fog: 0.0019,
    exposure: 1.02,
    deck: { base: 0x0d3560, panel: 0x1c6796, line: 0xa8f4ff, pulse: 0x52ffb0, gloss: 0.8 },
    danger: 0xff2a80,
    rail: 0x4dffb8,
    air: 'snow',
  },
  volcano: {
    sky: { top: 0x0a0712, mid: 0x241026, low: 0x8a2a1a, deep: 0x3c0f0a },
    sun: { dir: [0.3, 0.2, -0.93], color: 0xff8a4a, gain: 1.15 },
    ambient: { sky: 0x6a5c86, ground: 0xc83a14, gain: 0.5 },
    rim: { color: 0xff9a5a, gain: 0.45 },
    fog: 0.0019,
    exposure: 1.05,
    deck: { base: 0x0f0d14, panel: 0x211b26, line: 0xff9a1e, pulse: 0xffe08a, gloss: 0.6 },
    danger: 0x1ecbff,
    rail: 0x38d8ff,
    air: 'embers',
  },
};
