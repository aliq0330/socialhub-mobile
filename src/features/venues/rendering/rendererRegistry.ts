import type { VenueRenderer } from './types';

const renderers = new Map<string, VenueRenderer>();

export const DEFAULT_RENDERER_ID = 'placeholder-2d';

/**
 * Register a renderer under the id a venue manifest names in `visual.renderer`.
 * Example for later: `registerRenderer('r3f-basic', R3FVenueScene)`.
 */
export function registerRenderer(id: string, renderer: VenueRenderer): void {
  renderers.set(id, renderer);
}

/** Falls back to the default renderer when a venue names one that is not installed. */
export function getRenderer(id: string): VenueRenderer {
  return renderers.get(id) ?? (renderers.get(DEFAULT_RENDERER_ID) as VenueRenderer);
}
