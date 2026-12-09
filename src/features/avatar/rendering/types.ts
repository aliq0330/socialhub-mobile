import type { ComponentType } from 'react';

import type { AnimationId } from '../domain/animation';
import type { AvatarConfig } from '../domain/types';

export type AvatarFraming = 'full' | 'bust';

export interface AvatarRendererProps {
  config: AvatarConfig;
  /** Height in points of the rendered avatar. */
  size: number;
  framing?: AvatarFraming;
  animation?: AnimationId;
}

export interface RendererProbe {
  available: boolean;
  /** Why it is not available (shown to the user and in the docs). */
  reason?: string;
}

/**
 * A renderer turns the renderer-independent AvatarConfig into pixels. The app talks only to this
 * interface, so a Three.js renderer can be added without touching the data model or any screen.
 */
export interface AvatarRendererAdapter {
  id: 'svg2d' | 'three';
  label: string;
  kind: '2d' | '3d';
  /** Animation ids this renderer can really play. */
  supportedAnimations: readonly AnimationId[];
  probe(): RendererProbe;
  Component: ComponentType<AvatarRendererProps> | null;
}
