import type { WorldRendererAdapter } from './rendererRegistry';
import { ThreeWorldView } from './three/ThreeWorldView';
import { translate } from '../../../core/i18n/translate.ts';

/**
 * The 3D world: Three.js on expo-gl, avatars assembled from the players' avatar configs and venues from their
 * layouts (no model files). It is registered as available and preferred, but see docs/MOBILE-3D-PERFORMANCE.md:
 * it has been rendered and screenshotted in a desktop browser (WebGL), NOT yet on a phone. If a graphics context
 * cannot be created at runtime, the view switches itself to the 2D renderer and tells the user.
 */
export const threeWorldRenderer: WorldRendererAdapter = {
  id: 'three-3d',
  get label() { return translate('multiplayer.threeWorldRenderer.text3DWorld'); },
  kind: '3d',
  probe: () => ({ available: true }),
  Component: ThreeWorldView,
};
