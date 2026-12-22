import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { AppState, PixelRatio, Platform } from 'react-native';

import { surfaceOf } from '../options';
import { createScreenQueue, type ScreenQueue } from './screenQueue';

/** The drawing buffer of a view of `size` points drawn at `scale`: on a phone `gl.drawingBufferWidth` keeps its first value for good. */
export function bufferOf(gl: ExpoWebGLRenderingContext, size: { w: number; h: number } | null, scale: number): { w: number; h: number } {
  if (Platform.OS === 'web' || !size) return { w: gl.drawingBufferWidth, h: gl.drawingBufferHeight };
  const s = surfaceOf(size, scale, PixelRatio.get());
  return { w: s.pixelW, h: s.pixelH };
}

/**
 * What one picture really costs this phone (ms), measured by drawing a few and waiting for the graphics chip to finish them. The phone
 * draws on another thread and never makes the game wait, so the frame clock alone does not see a chip that cannot keep up: the pictures
 * just come later and later. Waiting is only fine behind a loading screen; never call this while playing. Null: could not measure.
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
