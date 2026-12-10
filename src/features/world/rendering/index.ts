import { registerWorldRenderer } from './rendererRegistry';
import { threeWorldRenderer } from './threeWorldRenderer';

registerWorldRenderer(threeWorldRenderer);

export * from './rendererRegistry';
