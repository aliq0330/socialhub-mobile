import type { FileRef } from '../../../kit/stage/assets';
import { packed } from '../../../kit/stage/assets';
import type { MapId } from '../engine/maps';
import { SKIES, type SkyLook } from '../skins';

/** What is under an arena and round it: a sea of clouds, water, or space with a planet. */
export type Below = 'clouds' | 'sea' | 'space';
export interface World {
  below: Below;
  /** The arena's own hour, seen as long as the player has not chosen a sky of their own; `always`: no other sky fits. */
  sky: SkyLook; always?: boolean;
  /** Icing and metal shine: the model brings the directions of its faces. */
  gloss: number;
  /** How strongly the drawn pattern is seen on each of the three kinds of ground. */
  grain: readonly [number, number, number];
  /** How soon the distance swallows things. */
  fog: number;
  /** Colour of the rising air, and of what floats in the air everywhere (null = nothing). */
  draft: string; motes: { colors: readonly [string, string, string]; size: number; fall: number; drift: number; glow: number } | null;
  /** How high its splash is, and what it is made of. */
  splash: string;
}
export const WORLDS: Readonly<Record<MapId, World>> = {
  isles: { below: 'clouds', sky: SKIES.day!, gloss: 0, grain: [1.15, 0.5, 1.3], fog: 0.0055, draft: '#B8EBFF', motes: null, splash: '#FFFFFF' },
  candy: {
    below: 'clouds', gloss: 0.8, grain: [0.35, 0.35, 0.9], fog: 0.0042, draft: '#FFC0E4', splash: '#FFE3F3',
    sky: { top: '#5C8FF5', middle: '#A9C6FF', foot: '#FFDDF0', sun: '#FFF1D8', power: 2.35, fill: '#DCC8FF', fillPower: 0.95, lit: '#FFFAFD', shade: '#F0A9DA', haze: '#F9D3EA', stars: 0 },
    motes: { colors: ['#FFFFFF', '#FFB3DC', '#FFE98A'], size: 0.075, fall: 0.35, drift: 0.5, glow: 0.35 },
  },
  pirate: {
    below: 'sea', gloss: 0, grain: [1.0, 0.45, 1.1], fog: 0.0038, draft: '#D8F4FF', splash: '#E8FAFF',
    sky: { top: '#2F78CE', middle: '#86BCE6', foot: '#FFE2B2', sun: '#FFD596', power: 2.6, fill: '#A8C6F4', fillPower: 0.92, lit: '#FFF3DA', shade: '#B8A6CC', haze: '#F3DDB8', stars: 0 },
    motes: { colors: ['#FFF3D0', '#FFFFFF', '#FFE0A0'], size: 0.045, fall: -0.15, drift: 1.4, glow: 0.5 },
  },
  space: {
    below: 'space', always: true, gloss: 1, grain: [0.55, 0.3, 1.2], fog: 0.0016, draft: '#6CF0FF', splash: '#9FE8FF',
    sky: { top: '#060A26', middle: '#17124A', foot: '#2C1B63', sun: '#FFF3E0', power: 2.5, fill: '#8C9BF5', fillPower: 0.85, lit: '#D4E4FF', shade: '#2A2F6E', haze: '#1B1A4E', stars: 1 },
    motes: { colors: ['#9FF2FF', '#FFFFFF', '#C6A8FF'], size: 0.05, fall: 0, drift: 0.25, glow: 0.9 },
  },
};
/** The model of an arena, its pattern and its light: each arena is a pack of its own, so a phone reads only the one that is played. */
export const FILES: Readonly<Record<MapId, readonly [model: FileRef, detail: FileRef, light: FileRef]>> = {
  isles: [packed('balloons', 'isles.glb'), packed('balloons', 'detail.jpg'), packed('balloons', 'light.jpg')],
  candy: [packed('balloonscandy', 'isles.glb'), packed('balloonscandy', 'detail.jpg'), packed('balloonscandy', 'light.jpg')],
  pirate: [packed('balloonspirate', 'isles.glb'), packed('balloonspirate', 'detail.jpg'), packed('balloonspirate', 'light.jpg')],
  space: [packed('balloonsspace', 'isles.glb'), packed('balloonsspace', 'detail.jpg'), packed('balloonsspace', 'light.jpg')],
};
/** The sky one sees: the player's own choice from the store, else the arena's own hour. */
export const skyFor = (map: MapId, chosen: SkyLook): SkyLook => { const w = WORLDS[map]; return w.always || chosen === SKIES.day ? w.sky : chosen; };
