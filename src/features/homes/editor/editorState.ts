import type { Room } from '../engine/plan.ts';
import type { AreaKind, Finish, HomeDoc, Id, RoomUse, WallKind } from '../engine/types.ts';
import type { CameraMode } from './rig.ts';

export type Panel = 'build' | 'furnish' | 'material' | 'light' | 'world';

/** What the finger does on the picture. Null: choose and move things. */
export type Tool =
  | { t: 'wall'; k: WallKind }
  | { t: 'room'; use: RoomUse }
  | { t: 'area'; k: AreaKind }
  | { t: 'opening'; k: string }
  | { t: 'stair' }
  | { t: 'piece'; k: string }
  /** `wide`: a whole room's walls, or the whole outside. */
  | { t: 'paint'; f: Finish; wide: boolean };

/** What is chosen: parts of the document by id, or a room. */
export interface Choice {
  ids: readonly Id[];
  room: { level: number; x: number; z: number } | null;
}
export const NOTHING: Choice = { ids: [], room: null };

export interface EditorState {
  panel: Panel | null;
  tool: Tool | null;
  choice: Choice;
  /** Several things at once. */
  many: boolean;
  level: number;
  /** The whole house with its roof, or one level laid open. */
  whole: boolean;
  walls: 'up' | 'auto' | 'down';
  camera: CameraMode;
  /** 0 = free. */
  grid: number;
  measures: boolean;
}
export const START: EditorState = { panel: null, tool: null, choice: NOTHING, many: false, level: 0, whole: true, walls: 'auto', camera: 'orbit', grid: 0.1, measures: true };

export const GRIDS = [0, 0.05, 0.1, 0.25, 0.5] as const;

/** What the editor needs of the open home. */
export interface DocPort {
  readonly doc: HomeDoc | null;
  change(doc: HomeDoc, tag?: string | null): void;
  settle(): void;
}
export type { Room };
