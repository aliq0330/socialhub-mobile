import type { SurfaceId } from '../engine/map.ts';
import type { TextureSet } from './assetFiles.ts';

/**
 * What every surface is made of: its picture, size and how light it is. Pure, because the light bake (`tools/nightfall/bake_light.mts`)
 * needs the same numbers for the sunlight that walls and ground throw on.
 */
export interface SurfaceDef {
  set: TextureSet | null;
  /** Metres of one picture. */
  scale: number;
  color: number;
  rough: number;
  metal: number;
  /** How light the surface is on average. */
  albedo: number;
  /** Average of its picture (linear), so the colour can be set to match. */
  mean: number;
  /** The picture has the colour already: only its lightness is set. */
  own?: boolean;
  /** How much of the picture's contrast stays (default 0.75; `own` pictures keep all). */
  keep?: number;
}

const paint = (color: number): SurfaceDef => ({ set: 'painted', scale: 2.5, color, rough: 0.5, metal: 0.15, albedo: 0.15, mean: 0.058, keep: 0.3 });
const plaster = (color: number, albedo: number): SurfaceDef => ({ set: 'plaster', scale: 3, color, rough: 0.95, metal: 0, albedo, mean: 0.2583, keep: 1 });
const profile = (color: number, albedo: number): SurfaceDef => ({ set: 'profile', scale: 2, color, rough: 0.55, metal: 0.1, albedo, mean: 0.0406, keep: 0.7 });

export const SURFACES: Record<SurfaceId, SurfaceDef> = {
  asphalt: { set: 'asphalt', scale: 5, color: 0x9a9ca2, rough: 0.5, metal: 0.02, albedo: 0.062, mean: 0.066 },
  concrete: { set: 'concrete', scale: 3.5, color: 0xb0aca4, rough: 0.85, metal: 0, albedo: 0.24, mean: 0.092 },
  panel: { set: 'panel', scale: 3, color: 0x9aa6ae, rough: 0.6, metal: 0.12, albedo: 0.24, mean: 0.114 },
  brick: { set: 'brick', scale: 2.5, color: 0xb09484, rough: 0.88, metal: 0, albedo: 0.17, mean: 0.072 },
  sheet: { set: 'sheet', scale: 3, color: 0x93a0a8, rough: 0.5, metal: 0.22, albedo: 0.21, mean: 0.078 },
  painted: { set: 'painted', scale: 3, color: 0xb0b0b0, rough: 0.6, metal: 0.1, albedo: 0.24, mean: 0.058, keep: 0.3 },
  plate: { set: 'plate', scale: 2, color: 0x949ba0, rough: 0.45, metal: 0.35, albedo: 0.2, mean: 0.041 },
  rust: { set: 'rust', scale: 2.5, color: 0xa88870, rough: 0.8, metal: 0.12, albedo: 0.12, mean: 0.0104, keep: 0.3 },
  wood: { set: 'wood', scale: 2, color: 0xb09a78, rough: 0.85, metal: 0, albedo: 0.21, mean: 0.108 },
  tiles: { set: 'tiles', scale: 3, color: 0xa0a0a0, rough: 0.8, metal: 0, albedo: 0.18, mean: 0.041 },
  glass: { set: null, scale: 1, color: 0x8fb0c0, rough: 0.05, metal: 0.2, albedo: 0.2, mean: 1 },
  container_red: paint(0xa05548),
  container_blue: paint(0x4d6f94),
  container_green: paint(0x5d7d5a),
  container_grey: paint(0x80868c),
  // Desert bazaar
  sand: { set: 'sand', scale: 4, color: 0xc89a72, rough: 1, metal: 0, albedo: 0.3, mean: 0.2075, own: true },
  cobble: { set: 'cobble', scale: 3, color: 0xb09a80, rough: 0.9, metal: 0, albedo: 0.26, mean: 0.2337, own: true },
  plaster_sand: plaster(0xe2bf94, 0.42),
  plaster_white: plaster(0xf0e6d6, 0.6),
  plaster_ochre: plaster(0xd99a52, 0.34),
  plaster_rose: plaster(0xcf8468, 0.3),
  plaster_blue: plaster(0x4f93a8, 0.24),
  worn: { set: 'worn', scale: 3, color: 0xb8a48c, rough: 0.95, metal: 0, albedo: 0.27, mean: 0.1844, own: true },
  sandstone: { set: 'sandstone', scale: 3, color: 0xd6b68c, rough: 0.95, metal: 0, albedo: 0.37, mean: 0.3672, own: true },
  bricks: { set: 'bricks', scale: 2.5, color: 0xcca07c, rough: 0.95, metal: 0, albedo: 0.32, mean: 0.3685, own: true },
  cloth: { set: 'plaster', scale: 1.4, color: 0xffffff, rough: 1, metal: 0, albedo: 0.6, mean: 0.2583 },
  // Glacier base
  snow: { set: 'snow', scale: 4, color: 0xeef2fa, rough: 0.8, metal: 0, albedo: 0.72, mean: 0.3789, own: true },
  track: { set: 'track', scale: 4, color: 0xb8bcc4, rough: 0.75, metal: 0, albedo: 0.4, mean: 0.1941, own: true },
  profile_white: profile(0xdfe4e8, 0.52),
  profile_orange: profile(0xd9682a, 0.24),
  profile_blue: profile(0x3a6ea0, 0.16),
  profile_dark: profile(0x4a5058, 0.08),
  rock: { set: 'rock', scale: 5, color: 0x74706c, rough: 0.95, metal: 0, albedo: 0.13, mean: 0.0733, own: true },
  ice: { set: 'snow', scale: 3, color: 0x8fc4e2, rough: 0.22, metal: 0, albedo: 0.42, mean: 0.3789 },
};

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** Average colour of a surface (linear light): what it throws on. */
export function surfaceAverage(s: SurfaceId): [number, number, number] {
  const d = SURFACES[s];
  const c = [lin((d.color >> 16) / 255), lin(((d.color >> 8) & 255) / 255), lin((d.color & 255) / 255)] as [number, number, number];
  const k = d.albedo / Math.max(0.01, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  return [Math.min(0.9, c[0] * k), Math.min(0.9, c[1] * k), Math.min(0.9, c[2] * k)];
}
