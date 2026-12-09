import type { ComponentType } from 'react';

import type { SceneModel } from '../engine';

/** A renderer turns a renderer-agnostic `SceneModel` into pixels. */
export interface VenueRendererProps {
  model: SceneModel;
  /** Names for avatars, so renderers do not need user data. */
  highlightUserId?: string;
}

export type VenueRenderer = ComponentType<VenueRendererProps>;
