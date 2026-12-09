import { Placeholder2DRenderer } from './Placeholder2DRenderer';
import { DEFAULT_RENDERER_ID, registerRenderer } from './rendererRegistry';

registerRenderer(DEFAULT_RENDERER_ID, Placeholder2DRenderer);

export { DEFAULT_RENDERER_ID, getRenderer, registerRenderer } from './rendererRegistry';
export type { VenueRenderer, VenueRendererProps } from './types';
