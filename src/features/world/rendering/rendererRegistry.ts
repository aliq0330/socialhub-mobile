import type { ComponentType } from 'react';

import type { AvatarConfig } from '../../avatar/domain/types';
import type { RenderState } from '../engine/worldEngine';
import type { WorldLayout } from '../engine/types';

export interface WorldRendererProps {
  layout: WorldLayout;
  frame: RenderState;
  /** Camera: yaw (radians, 0 = looking toward +z), zoom (1 = default). */
  camera: { yaw: number; zoom: number };
  width: number;
  height: number;
  /** Avatars of the players in the room, by user id. A player missing here is drawn as the generated stand-in. */
  avatars?: ReadonlyMap<string, AvatarConfig>;
  selectedUserId?: string | null;
  onSelectPlayer?: (userId: string) => void;
}

export interface WorldRendererProbe {
  available: boolean;
  reason?: string;
}

/**
 * Renderers draw the engine's `RenderState`; they never own game logic. The 2D top-down view is the always-working
 * fallback; the 3D view (Three.js on expo-gl) is preferred when its probe says it is available and falls back to 2D
 * by itself if a graphics context cannot be created.
 */
export interface WorldRendererAdapter {
  id: 'topdown-2d' | 'three-3d';
  label: string;
  kind: '2d' | '3d';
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

/** The first available renderer, preferring 3D when one is really available. */
export function getActiveWorldRenderer(prefer: '3d' | '2d' = '3d'): WorldRendererAdapter {
  const ready = adapters.filter((a) => a.probe().available && a.Component);
  if (prefer === '2d') return ready.find((a) => a.kind === '2d') ?? ready[0] ?? adapters[0]!;
  return ready.find((a) => a.kind === '3d') ?? ready[0] ?? adapters[0]!;
}
