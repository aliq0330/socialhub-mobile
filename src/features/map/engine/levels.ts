/**
 * What the map draws on phones of different strength. A level is chosen before the first picture (`core/gl/device.ts`, or what this phone was given last time) and
 * stays while the map is open; within it the picture eases itself in small steps (`core/gl/governor.ts`). Pure numbers.
 */
export type MapQuality = 'low' | 'medium' | 'high';

export interface MapLevel {
  /** Pixels drawn per point of the screen, at most. */
  pixels: number;
  /** Share of the woods, and how far fine things are seen. */
  trees: number;
  near: number;
  /** The same for the houses of a neighbourhood, by far the most points of a street seen from near. */
  houses: number;
  /** Pixels of the sun's shadow. */
  shadow: number;
  /** The picture is kept in eight bits: half the memory traffic, less glow at night. */
  bytes: boolean;
  /** Fine grain in grass, walls and water. */
  fine: boolean;
  /** The soft blur at the top and the bottom that makes a town look like a model. */
  tilt: boolean;
  /** Clouds over the far view, and how round they are. */
  clouds: number;
  round: 1 | 2;
  /** Share of the cars and people that move about. */
  crowd: number;
  /** Drops of rain or snow. */
  drops: number;
  /** Signs on the screen at once. */
  signs: number;
  /** So long (s) the sea, cars and clouds go on after the last touch, and the time (ms) between two pictures of them. */
  life: number;
  beat: number;
}

export const MAP_LEVELS: Readonly<Record<MapQuality, MapLevel>> = {
  low: { pixels: 1.35, trees: 0.4, near: 0.5, houses: 0.32, shadow: 1024, bytes: true, fine: false, tilt: false, clouds: 7, round: 1, crowd: 0.6, drops: 350, signs: 18, life: 4, beat: 66 },
  medium: { pixels: 1.8, trees: 0.75, near: 0.8, houses: 0.65, shadow: 1536, bytes: false, fine: true, tilt: true, clouds: 12, round: 1, crowd: 0.85, drops: 900, signs: 26, life: 10, beat: 50 },
  high: { pixels: 2.5, trees: 1, near: 1.15, houses: 1.15, shadow: 2048, bytes: false, fine: true, tilt: true, clouds: 15, round: 2, crowd: 1, drops: 1500, signs: 34, life: 24, beat: 33 },
};
