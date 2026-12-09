import type { AvatarRendererAdapter } from './types';
import { translate } from '../../../core/i18n/translate.ts';

/**
 * Placeholder for the Three.js (glTF/GLB, PBR, skeletal animation) renderer.
 *
 * It is registered so the architecture is real, but it reports itself UNAVAILABLE and renders
 * nothing. Reasons, checked when this was written:
 *  - no GLB assets are bundled (see assets/asset-manifest.json: the only 3D pack is "planned" and
 *    its licence is not yet verified);
 *  - `three`, `@react-three/fiber` and `expo-gl` are not installed. `expo-gl` is part of Expo Go
 *    (SDK 58), but running a glTF scene through it was never verified on a device;
 *  - installing an unverified 3D stack "on assumption" is exactly what we avoid.
 * When those are done, implement `Component` and flip `probe()`: no screen has to change.
 */
export const threeRenderer: AvatarRendererAdapter = {
  id: 'three',
  get label() { return translate('avatar.threeRenderer.text3DThreeJs'); },
  kind: '3d',
  supportedAnimations: [],
  probe: () => ({
    available: false,
    reason: translate('avatar.threeRenderer.text3DRendererSetUpYet'),
  }),
  Component: null,
};
