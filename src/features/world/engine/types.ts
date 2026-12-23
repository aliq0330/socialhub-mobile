/**
 * Shared kernel of the Multiplayer World Engine.
 *
 * Everything under `engine/` is plain TypeScript: no React, no React Native, no Expo, no Supabase and no
 * renderer. It is unit-tested in Node and can drive a 2D view today and a 3D view later.
 *
 * Coordinates: metres on the ground plane. `x` goes right, `z` goes "forward" (up the screen in a top-down
 * view), `rot` is the facing angle in radians (0 = +z, positive turns towards +x).
 */

export type UserId = string;
export type RoomId = string;

export interface Vec2 {
  x: number;
  z: number;
}

export type MovementState = 'idle' | 'walk' | 'run' | 'sit';

/** What a player's body does; `rendering/three/roomAvatars.ts` names the avatar clip of each. */
export type PlayerAnimation =
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'dance'
  | 'sit'
  | 'stand'
  | 'clap'
  | 'laugh'
  | 'cry'
  | 'celebrate'
  | 'handOnHip'
  | 'salute'
  | 'kiss'
  | DanceAnimation;

/** The dances of the emote wheel's third page. */
export type DanceAnimation = 'macarena' | 'twist' | 'salsa' | 'robot' | 'samba' | 'belly' | 'shuffle';

export type ConnectionState = 'connected' | 'reconnecting' | 'offline';

export interface PlayerState {
  userId: UserId;
  x: number;
  z: number;
  rot: number;
  movement: MovementState;
  animation: PlayerAnimation;
  /** Seat the player sits on, when `movement` is `sit`. */
  seatId: string | null;
  /** Storey of a building with several (homes); left out = the ground floor, the only one of a venue. */
  level?: number;
}

/** What the engine knows about one player, local or remote. */
export interface PlayerInfo {
  userId: UserId;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isHost: boolean;
  isModerator: boolean;
  muted: boolean;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SpawnPoint extends Vec2 {
  rot: number;
}

/** Who a seat is meant for. A seat without a role is a guest seat. Ceremony roles (everything but `guest`) are reserved for the room's host and moderators. */
export type SeatRole = 'guest' | 'partner' | 'witness' | 'registrar' | 'judge' | 'clerk';

export interface Seat extends Vec2 {
  id: string;
  /** Direction the seated avatar faces. */
  rot: number;
  zoneId?: string;
  role?: SeatRole;
  /** Height of the seat above the floor and how one uses it (homes: sofas, stools and beds of every size); left out = an ordinary chair. */
  y?: number;
  pose?: 'sit' | 'lie';
}

export type InteractionPointKind = 'door' | 'stage' | 'bar' | 'screen' | 'photo' | 'game' | 'shop' | 'info' | 'bench';

export interface InteractionPoint extends Vec2 {
  id: string;
  kind: InteractionPointKind;
  label: string;
  radius: number;
  zoneId?: string;
}

/** A raised floor (a dais). Walking onto it lifts the avatar along a ramp in front of its edge. Presentation only: the engine stays flat. */
export interface RaisedArea {
  rect: Rect;
  height: number;
  /** Length of the ramp in front of `rect.minZ`. */
  ramp: number;
  /** Length of the ramps along the two sides (`rect.minX` and `rect.maxX`); none when left out. */
  sideRamp?: number;
  /** Height the ramp starts from (default 0): a tier of a stepped floor starts at the height of the tier in front of it. */
  base?: number;
  /** The area is entered from its `maxZ` side and rises towards -z (the ramp lies behind `rect.maxZ`): the rows of a cinema rise away from the screen. */
  fromBack?: boolean;
}

export type CapacityTier = 'small' | 'medium' | 'large';

/** Spatial description of one venue. Pure data; a renderer decides how it looks. */
export interface WorldLayout {
  venueId: string;
  /** Walkable area. Nothing may leave it. */
  bounds: Rect;
  /** Solid boxes (walls, counters, tables) players cannot enter. */
  colliders: readonly Rect[];
  spawnPoints: readonly SpawnPoint[];
  seats: readonly Seat[];
  interactionPoints: readonly InteractionPoint[];
  /** Target size class. A target, not a promise: see docs/MOBILE-3D-PERFORMANCE.md. */
  capacityTier: CapacityTier;
  /** Default and hard maximum for rooms of this venue (the backend allows up to 200). */
  capacity: { default: number; max: number };
  /** Suggested floor colour key for the 2D view; a future 3D scene uses `sceneAssetId` instead. */
  theme: 'indoor' | 'outdoor' | 'water' | 'stage';
  sceneAssetId: string;
}

export const TIER_CAPACITY: Record<CapacityTier, number> = { small: 10, medium: 25, large: 50 };
