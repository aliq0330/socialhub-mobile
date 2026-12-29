import type { ComponentType } from 'react';

import type { PlayerAnimation } from '@/shared/venue/emotes';
import type { AvatarCreatorConfig } from '../../avatar/public.ts';
import type { HeldClip } from '../engine/playerManager';
import type { RenderState } from '../engine/worldEngine';
import type { WorldLayout } from '../engine/types';

import type { QualityLevel } from './three/quality';

/** A sign that stands over something of the venue (a game table, a machine): what goes on there now. Metres, like the layout. */
export interface WorldBoard {
  id: string;
  x: number;
  y: number;
  z: number;
  title: string;
  note?: string;
  /** 'idle': nobody there, 'wait': somebody waits for others, 'live': it is going on. */
  tone: 'idle' | 'wait' | 'live';
}

/** An upright picture on a wall at the +z side of the venue (the cinema's screen), in metres. */
export interface WallScreen {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
}
/** Where such a wall screen lies on the phone, in points. */
export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Light effects of a place in time with its music. */
export interface WorldMood {
  /** Up to three colours the beams take in turn. */
  colors: readonly string[];
  /** Beats a minute, and the moment (this phone's clock, ms) of a beat. */
  bpm: number;
  beatAt: number;
  /** 0..1: how lively. */
  energy: number;
  fog: boolean;
  /** The hall goes wild from this moment on (ms), and hands go up at this one: light, smoke. */
  wildAt?: number | null;
  handsAt?: number | null;
}

export interface CrewMember {
  id: string;
  avatar: AvatarCreatorConfig;
  x: number;
  z: number;
  /** Heading in radians, 0 = toward +z. */
  rot: number;
  movement?: 'idle' | 'walk';
  animation: PlayerAnimation;
  /** Who works here moves by themselves: asked once a picture, with the seconds of this phone's clock and whether they can be seen yet. */
  live?: (now: number, seen: boolean) => CrewPose;
  /** What hangs over their head: "Barista". */
  title?: string;
  held?: HeldClip | null;
}

/** An open register on a table: people sign in it with a pen (`rendering/three/register.ts`). Metres; heights over the floor it stands on. */
export interface WorldRegister {
  /** The middle of the open book, and how high its pages are. It looks towards +z, where the signers sit. */
  x: number;
  y: number;
  z: number;
  /** The names: points from the middle of the book, as wide as the hall counts them, and how many of them are written by now. */
  names: readonly { way: readonly (readonly [number, number])[]; drawn: number }[];
  /** The tip of the pen, and how far it stands up in a hand: 0 it lies on the page, 1 it writes. */
  pen: { x: number; y: number; z: number; held: number };
}

/** What somebody who works in the venue does right now (the café's barista: `src/features/places/engine/barista.ts`). */
export interface CrewPose {
  x: number;
  z: number;
  rot: number;
  /** A movement of `assets/avatars/staff.glb` or `clips.glb`. */
  clip: string;
  /** Metres a second over the floor: the feet keep pace with it. */
  speed: number;
  things: readonly CrewThing[];
  /** Held at this second of the clip: who plays music moves with it. */
  at?: number;
  /** Said out loud, already in the language of the phone. */
  say: string | null;
  look: { x: number; z: number } | null;
}
/** What a place asks of somebody of the room who stands still at the right spot (who has the decks plays): a movement of `staff.glb`, where they look, the second of it. */
export interface Acting {
  clip: string;
  rot: number;
  at?: number;
}
/** A thing in a hand, on the tray or put down in the room. The same `id` glides from one to the next. */
export interface CrewThing {
  id: string;
  what: ThingLook;
  at: 'left' | 'right' | 'tray' | { x: number; y: number; z: number };
}
export type ThingLook = 'tea' | 'coffee' | 'cake' | 'lemonade' | 'cocktail' | 'popcorn' | 'soda' | 'tray' | 'glass' | 'cloth' | 'pot' | 'shaker' | 'bottle';

/** Points in metres, y above the floor. */
export interface WorldShot {
  eye: { x: number; y: number; z: number };
  at: { x: number; y: number; z: number };
  /** Metres that must fit into the picture from side to side at `at`: an upright phone sees as much of it as one held sideways. */
  wide: number;
}

export interface WorldRendererProps {
  layout: WorldLayout;
  frame: RenderState;
  /** The screen around the picture is worked out seldom (`onLevel`): this gives the people as they are right now, for every picture. */
  live?: () => RenderState | null;
  /** The level of detail the view draws with, at the start and whenever it changes. */
  onLevel?: (level: QualityLevel) => void;
  /** Camera: yaw (radians, 0 = looking toward +z), pitch (radians, 0 = default tilt, see `MIN_PITCH`/`MAX_PITCH`), zoom (1 = default). */
  camera: { yaw: number; pitch: number; zoom: number };
  /** Somebody sat down: the yaw from which they and their table are seen best. The view glides there by itself. */
  onTurn?: (yaw: number) => void;
  width: number;
  height: number;
  /** 3D avatars (creator settings) of the players in the room, by user id. A player missing here gets the default 3D avatar. */
  avatars?: ReadonlyMap<string, AvatarCreatorConfig>;
  selectedUserId?: string | null;
  /** Who is talking right now: a ring lights up under their feet. */
  speaking?: ReadonlySet<string>;
  /** Shows the performance numbers (fps, full avatars, triangles, load times) over the view. Off unless the player turns it on. */
  showPerf?: boolean;
  onSelectPlayer?: (userId: string) => void;
  /** A tap landed on a seat: the screen asks the engine to walk there and sit. */
  onSelectSeat?: (seatId: string) => void;
  /** A tap landed on the floor: walk there. */
  onSelectGround?: (x: number, z: number) => void;
  boards?: readonly WorldBoard[];
  /** A tap landed on such a sign. */
  onSelectBoard?: (id: string) => void;
  /**
   * Look at a wall screen from one's seat; `onScreen` says where it lies on the phone, so a film can be laid over it exactly. With `fit` it is the other way
   * round: the wall screen is brought behind that place of the phone.
   */
  film?: { screen: WallScreen; onScreen: (rect: ScreenRect | null) => void; fit?: ScreenRect | null } | null;
  mood?: WorldMood | null;
  /** People of the venue who are nobody's avatar (the registrar): drawn like the others, without a name tag. */
  crew?: readonly CrewMember[];
  /** Asked for everybody who stands still, once a picture (`now` in ms of this phone's clock). */
  /** Somebody everybody looks at from everywhere (the DJ at the decks): drawn complete however far away. */
  star?: string | null;
  acting?: (who: { userId: string; x: number; z: number }, now: number) => Acting | null;
  register?: WorldRegister | null;
  /** A camera on a tripod instead of the one behind the player: a ceremony is shown like a film. */
  shot?: WorldShot | null;
  /** Where the buttons at the top of the screen end (pixels): no name tag is drawn above it. */
  topEdge?: number;
  /**
   * The name tags do not take touches themselves (the camera surface owns every touch so the view turns the moment a finger moves).
   * The renderer puts a function here; the surface calls it with the position of a short tap, and the renderer opens the player under it.
   */
  tapRef?: { current: ((x: number, y: number) => void) | null };
  /** True while another screen (a game table) covers the world: the scene stays loaded but nothing is drawn. Saves GPU and battery. */
  paused?: boolean;
}

export interface WorldRendererProbe {
  available: boolean;
  reason?: string;
}

/**
 * Renderers draw the engine's `RenderState`; they never own game logic. The world is 3D only (Three.js on expo-gl, every player
 * with their own 3D avatar); the registry stays so another renderer could be added without touching the screen.
 */
export interface WorldRendererAdapter {
  id: 'three-3d';
  label: string;
  kind: '3d';
  probe(): WorldRendererProbe;
  Component: ComponentType<WorldRendererProps> | null;
}

const adapters: WorldRendererAdapter[] = [];

export function registerWorldRenderer(a: WorldRendererAdapter): void {
  const i = adapters.findIndex((x) => x.id === a.id);
  if (i >= 0) adapters[i] = a;
  else adapters.push(a);
}

export function listWorldRenderers(): readonly WorldRendererAdapter[] {
  return adapters;
}

/** The first available renderer. */
export function getActiveWorldRenderer(): WorldRendererAdapter {
  return adapters.find((a) => a.probe().available && a.Component) ?? adapters[0]!;
}
