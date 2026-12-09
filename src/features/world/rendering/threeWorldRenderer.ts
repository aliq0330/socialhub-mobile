import type { WorldRendererAdapter } from './rendererRegistry';

/**
 * Placeholder for the real 3D world. It is deliberately not implemented: expo-gl ships with Expo Go for
 * SDK 58, but loading GLB avatars/scenes with Three.js has never been verified on a phone in this project.
 * Until a person has run it on a device, `available` stays false and the app uses the 2D renderer.
 */
export const threeWorldRenderer: WorldRendererAdapter = {
  id: 'three-3d',
  label: '3D world (Three.js)',
  kind: '3d',
  probe: () => ({
    available: false,
    reason: 'The 3D scene is not built or tested on a device yet. The 2D top-down view is used instead.',
  }),
  Component: null,
};
