import type { ComponentType } from 'react';

import type { AvatarCreatorConfig } from '../../avatar/public.ts';
import type { RenderState } from '../engine/worldEngine';
import type { WorldLayout } from '../engine/types';

export interface WorldRendererProps {
  layout: WorldLayout;
  frame: RenderState;
  /** Camera: yaw (radians, 0 = looking toward +z), pitch (radians, 0 = default tilt, see `MIN_PITCH`/`MAX_PITCH`), zoom (1 = default). */
  camera: { yaw: number; pitch: number; zoom: number };
  width: number;
  height: number;
  /** 3D avatars (creator settings) of the players in the room, by user id. A player missing here gets the default 3D avatar. */
  avatars?: ReadonlyMap<string, AvatarCreatorConfig>;
  selectedUserId?: string | null;
  /** Shows the performance numbers (fps, full avatars, triangles, load times) over the view. Off unless the player turns it on. */
  showPerf?: boolean;
  onSelectPlayer?: (userId: string) => void;
  /** A tap landed on a seat: the screen asks the engine to walk there and sit. */
  onSelectSeat?: (seatId: string) => void;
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
