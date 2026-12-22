import type { MapDef } from '../engine/map.ts';

/**
 * How a map looks and sounds: light, sky, weather, colour grade. Numbers only (the pictures are in `assetFiles.ts`), so the light bake
 * reads them too. Colours are linear light unless they are hex.
 */
type Rgb = readonly [number, number, number];

export interface MapLook {
  /** Fog, and the lowest sky: distance melts into the horizon. */
  fog: Rgb;
  /** Fog density = this / view distance. */
  fogDensity: number;
  /** Brightness of the picture at the middle of the slider. */
  exposure: number;
  /** The one strong light: the moon, or the sun of a map with `MapDef.sun`. */
  sun: { color: number; level: number };
  hemi: { sky: number; ground: number; level: number; cheapLevel: number };
  /** evening: drawn in the shader with the city around; photo: a picture of a real sky. */
  /** Share of the sky's light (from around, soft, mirrored) that is left where no sky is seen. */
  dark: Rgb;
  sky: 'evening' | 'photo';
  /** What the reflections see below the horizon. */
  under: Rgb;
  weather: 'rain' | 'snow' | 'dust';
  /** Snow or sand that settled on what lies open to the sky. */
  cover: { kind: 'snow' | 'sand'; color: Rgb } | null;
  /** 0..1: streaks and dirt on the walls. */
  dirt: number;
  /** How bright smoke and dust are. */
  smoke: number;
  /** Lights of the weapon in the hand. */
  hand: { sky: number; ground: number; hemi: number; key: number; level: number; fill: number };
  grade: { shade: Rgb; light: Rgb; colour: number; contrast: number; edge: number };
  /** Share of windows with light. */
  windows: number;
  /** Glow and light cones of the lamps, 0..1. */
  glow: number;
  sound: { rain: number; wind: number; city: number; hum: number; thunder: boolean };
}

const INDUSTRIAL: MapLook = {
  fog: [0.05, 0.085, 0.165],
  fogDensity: 1.15,
  exposure: 1.35,
  sun: { color: 0xb4ccff, level: 2.1 },
  hemi: { sky: 0x7f9fdc, ground: 0x3a3f52, level: 2.1, cheapLevel: 2.6 },
  dark: [0.62, 0.5, 0.12],
  sky: 'evening',
  under: [0.03, 0.04, 0.065],
  weather: 'rain',
  cover: null,
  dirt: 1,
  smoke: 1,
  hand: { sky: 0x9db8ea, ground: 0x3a3844, hemi: 1.9, key: 0xc4d6ff, level: 1.7, fill: 0.5 },
  grade: { shade: [-0.012, 0, 0.03], light: [1.05, 1, 0.93], colour: 1.1, contrast: 0.22, edge: 0.42 },
  windows: 0.26,
  glow: 1,
  sound: { rain: 1, wind: 1, city: 1, hum: 1, thunder: true },
};

const BAZAAR: MapLook = {
  fog: [0.62, 0.5, 0.4],
  fogDensity: 0.42,
  exposure: 1,
  sun: { color: 0xffd2a0, level: 6.2 },
  hemi: { sky: 0xa8c4ec, ground: 0xb08a68, level: 1.5, cheapLevel: 2.1 },
  dark: [0.12, 0.1, 0.03],
  sky: 'photo',
  under: [0.36, 0.26, 0.18],
  weather: 'dust',
  cover: { kind: 'sand', color: [0.4, 0.25, 0.15] },
  dirt: 0.2,
  smoke: 3.2,
  hand: { sky: 0xb8cdf0, ground: 0xb08a68, hemi: 1.9, key: 0xffd2a0, level: 3.6, fill: 0.5 },
  grade: { shade: [-0.004, 0, 0.016], light: [1.03, 1, 0.95], colour: 1.08, contrast: 0.2, edge: 0.26 },
  windows: 0,
  glow: 0.35,
  sound: { rain: 0, wind: 0.8, city: 0.25, hum: 0.5, thunder: false },
};

const GLACIER: MapLook = {
  fog: [0.56, 0.66, 0.8],
  fogDensity: 0.4,
  exposure: 0.86,
  sun: { color: 0xffe2c0, level: 3.6 },
  hemi: { sky: 0x9fc0f4, ground: 0xa8b8d0, level: 1.15, cheapLevel: 1.7 },
  dark: [0.12, 0.1, 0.03],
  sky: 'photo',
  under: [0.5, 0.56, 0.66],
  weather: 'snow',
  cover: { kind: 'snow', color: [0.7, 0.75, 0.84] },
  dirt: 0.3,
  smoke: 3.4,
  hand: { sky: 0xb4ccf6, ground: 0xa8b8d0, hemi: 1.9, key: 0xffe6c8, level: 3, fill: 0.4 },
  grade: { shade: [-0.008, 0, 0.02], light: [1.02, 1, 0.98], colour: 1.08, contrast: 0.2, edge: 0.24 },
  windows: 0.12,
  glow: 0.45,
  sound: { rain: 0, wind: 1.5, city: 0, hum: 0.8, thunder: false },
};

const LOOKS: Record<string, MapLook> = { industrial: INDUSTRIAL, bazaar: BAZAAR, glacier: GLACIER };
export const lookOf = (map: Pick<MapDef, 'id'>): MapLook => LOOKS[map.id] ?? INDUSTRIAL;
