import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { PixelRatio, Platform } from 'react-native';

import { surfaceOf } from '../options';

export { pictureCost, screenQueueOf } from '@/core/gl/pictures';

/** The drawing buffer of a view of `size` points drawn at `scale`: on a phone `gl.drawingBufferWidth` keeps its first value for good. */
export function bufferOf(gl: ExpoWebGLRenderingContext, size: { w: number; h: number } | null, scale: number): { w: number; h: number } {
  if (Platform.OS === 'web' || !size) return { w: gl.drawingBufferWidth, h: gl.drawingBufferHeight };
  const s = surfaceOf(size, scale, PixelRatio.get());
  return { w: s.pixelW, h: s.pixelH };
}
