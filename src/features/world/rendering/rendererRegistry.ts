import type { ComponentType } from 'react';

import type { RenderState } from '../engine/worldEngine';
import type { WorldLayout } from '../engine/types';

export interface WorldRendererProps {
  layout: WorldLayout;
  frame: RenderState;
  /** Camera: yaw (radians, 0 = looking toward +z), zoom (1 = default). */
  camera: { yaw: number; zoom: number };
  width: number;
  height: number;
  selectedUserId?: string | null;
  onSelectPlayer?: (userId: string) => void;
}

export interface WorldRendererProbe {
  available: boolean;
  reason?: string;
}

/**
 * Renderers draw the engine's `RenderState`; they never own game logic. The 2D top-down view is the only
 * working renderer. The 3D renderer is registered as UNAVAILABLE on purpose: a GLB/PBR Three.js scene has not
 * been verified on a device, and the app must not claim it.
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
export function getActiveWorldRenderer(): WorldRendererAdapter {
  const ready = adapters.filter((a) => a.probe().available && a.Component);
  return ready.find((a) => a.kind === '3d') ?? ready[0] ?? adapters[0]!;
}
