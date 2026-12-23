import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { AppState, Platform } from 'react-native';

import { createScreenQueue, type ScreenQueue } from './screenQueue';

/** The name of the graphics chip ("Adreno (TM) 610", "Apple A14 GPU"); empty when the phone does not say. */
export function gpuName(gl: ExpoWebGLRenderingContext): string {
  try {
    const more = Platform.OS === 'web' ? (gl.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL: number } | null) : null;
    return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  } catch {
    return '';
  }
}

/**
 * What one picture really costs this phone (ms), measured by drawing a few and waiting for the graphics chip to finish them. The phone
 * draws on another thread and never makes JavaScript wait, so the frame clock alone does not see a chip that cannot keep up: the pictures
 * just come later and later. Waiting is only fine behind a loading screen; never call this while somebody plays. Null: could not measure.
 */
export function pictureCost(gl: ExpoWebGLRenderingContext, draw: () => void, pictures = 4): number | null {
  if (Platform.OS === 'web' || AppState.currentState !== 'active') return null;
  const pixel = new Uint8Array(4);
  const finished = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  try {
    // The first one still compiles shaders and sends pictures.
    draw();
    finished();
    const from = performance.now();
    for (let i = 0; i < pictures; i++) draw();
    finished();
    return (performance.now() - from) / pictures;
  } catch {
    return null;
  }
}

/** The queue of pictures of this view (`screenQueue.ts`); `flushEXP` returns when the graphics thread has done everything asked before it. */
export function screenQueueOf(gl: ExpoWebGLRenderingContext): ScreenQueue {
  const native = Platform.OS !== 'web' && typeof gl.flushEXP === 'function';
  return createScreenQueue(native ? () => gl.flushEXP() : undefined, () => AppState.currentState === 'active');
}
