import type * as THREE from 'three';

import type { GameOptions } from '../options';
import type { KitSpec } from '../useMatchKit';

import type { LobbyPlan } from './walk';

/** The built room of a game: its walls, its light, and what lives in it. */
export interface LobbyRoom {
  group: THREE.Group;
  /** The light of a place, laid over the people who stand there. */
  lightAt(x: number, z: number, out: THREE.Color): THREE.Color;
  update(dt: number, s: { time: number; /** Everybody is ready. */ ready: boolean; camera: THREE.PerspectiveCamera; aspect: number; motion: boolean }): void;
  lighten(): void;
  dispose(): void;
}
/** What a game brings for its lobby (`GameClientModule.Hall`): the plan, the room, its settings and sounds. */
export interface LobbyHall {
  plan: LobbyPlan;
  kit: KitSpec<string>;
  build(quality: { reflections: boolean; detail: number }, options: GameOptions): Promise<LobbyRoom>;
  /** Colours of the people, by their place in the list. */
  colors: readonly string[];
}
