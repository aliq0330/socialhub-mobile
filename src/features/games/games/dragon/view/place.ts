import type * as THREE from 'three';

import type { View } from '../engine/sim';
import type { Lava } from '../skins';

import type { Guard, Hide } from './beast';
import type { Bridge } from './glass';
import type { Way } from './way';

export interface PlaceStyle { lava: Lava; glass: string; dragon: string; egg: string; kraken: string; owl: string; snake: string; motion: boolean }
/** One of the four worlds, as the scene needs it: what stands, what one walks on, who guards it, and what everybody wants. Only one is ever loaded. */
export interface Place {
  way: Way;
  /** The picture's background, its exposure, and the lamps for people. */
  sky: THREE.ColorRepresentation; exposure: number;
  lamps: { above: THREE.ColorRepresentation; below: THREE.ColorRepresentation; soft: number; key: THREE.ColorRepresentation; bright: number; from: readonly [number, number, number]; rim: THREE.ColorRepresentation; edge: number };
  group: THREE.Group;
  bridge: Bridge;
  guards: readonly Guard[];
  /** Somebody falls until here, and what flies up then. */
  deep: number; splash: string;
  /** A glowing line on the ground before a low sweep. */
  line: string;
  /** Once a picture. `flash` 0..1: a strike lights the place. `v` is missing while nobody plays yet. */
  update(dt: number, time: number, flash: number, v: View | null): void;
  /** How a strike colours people. */
  tint(flash: number, out: THREE.Color): void;
  /** Drawn anew less often when a phone cannot keep up: what may be left away. */
  spare: readonly THREE.Object3D[];
  dispose(): void;
}
export type { Hide };
