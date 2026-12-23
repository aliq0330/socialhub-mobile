// WebGL 2 check for every expo-gl view (pure: no React, no storage, unit-tested under `node --test`).
//
// Three.js r163+ only renders into a WebGL 2 context; given a WebGL 1 context its constructor throws "WebGL 1 is not supported
// since r163". On Android, Expo Go's expo-gl first asks for an OpenGL ES 3 context and falls back to OpenGL ES 2 (= WebGL 1)
// when the phone's driver refuses it. Found on the owner's Android phone on 2026-12-13: the throw was not caught, so the app
// closed as soon as the 3D creator opened. Every 3D view now checks the context first and shows a clear message instead.

/** The few context fields the check reads (expo-gl's context has them; a browser's WebGL context too). */
export interface GlLike {
  /** Set by expo-gl: whether the native context is OpenGL ES 3 or newer. */
  supportsWebGL2?: boolean;
  VERSION?: number;
  getParameter?: (name: number) => unknown;
}

interface GlobalsLike {
  WebGLRenderingContext?: unknown;
  WebGL2RenderingContext?: unknown;
}

function isInstance(value: unknown, ctor: unknown): boolean {
  if (typeof ctor !== 'function') return false;
  try {
    return value instanceof (ctor as abstract new (...args: never[]) => unknown);
  } catch {
    return false;
  }
}

/**
 * Whether three.js can render into this context. False exactly when three.js would refuse it: expo-gl says it is not WebGL 2, or
 * it is a WebGL 1 context object (and not a WebGL 2 one).
 */
export function hasWebGL2(gl: GlLike, globals: GlobalsLike = globalThis as GlobalsLike): boolean {
  if (gl.supportsWebGL2 === false) return false;
  if (gl.supportsWebGL2 === true || isInstance(gl, globals.WebGL2RenderingContext)) return true;
  return !isInstance(gl, globals.WebGLRenderingContext);
}

/**
 * A real WebGL 2 context that three.js still mistakes for WebGL 1. Found on the owner's Android tablet (Xiaomi Pad 8, Android 16,
 * Expo Go, 2026-12-13): Expo Go's native expo-gl made `WebGL2RenderingContext` inherit from `WebGLRenderingContext` (newer
 * expo-gl releases no longer do), so `context instanceof WebGLRenderingContext` is true and three.js r163+ throws "WebGL 1 is not
 * supported" although the context is OpenGL ES 3.
 */
export function needsContextCheckWorkaround(gl: GlLike, globals: GlobalsLike = globalThis as GlobalsLike): boolean {
  return hasWebGL2(gl, globals) && isInstance(gl, globals.WebGLRenderingContext);
}

/** The driver's version string, e.g. "OpenGL ES 2.0 ..." (empty when it cannot be read). */
export function glVersionString(gl: GlLike): string {
  try {
    if (typeof gl.getParameter !== 'function' || typeof gl.VERSION !== 'number') return '';
    const v = gl.getParameter(gl.VERSION);
    return typeof v === 'string' ? v.slice(0, 80) : '';
  } catch {
    return '';
  }
}

/** Thrown before three.js would throw; its message is already translated for the screen. */
export class WebGL2UnsupportedError extends Error {
  readonly code = 'webgl2_unsupported';
  constructor(message: string) {
    super(message);
    this.name = 'WebGL2UnsupportedError'; // i18n-ignore: error class name, not shown
  }
}

export function isWebGL2Unsupported(error: unknown): boolean {
  return error instanceof WebGL2UnsupportedError || (error instanceof Error && /WebGL 1 is not supported/.test(error.message));
}

type SubData = (target: number, offset: number, data: ArrayBufferView | null, from?: number, length?: number) => void;

/**
 * expo-gl leaves out the last two arguments of `bufferSubData` ("only this part of the array", expo-gl 58, EXWebGLMethods.cpp): a phone sent the
 * whole array for every small change, and when the part did not begin at 0 the write went over the end of the buffer and nothing arrived at all.
 * This hands over just the part. Means the same in a browser.
 */
export function sendOnlyTheChange(gl: object): void {
  const g = gl as { bufferSubData?: SubData; __partial?: boolean };
  if (g.__partial || typeof g.bufferSubData !== 'function') return;
  const whole = g.bufferSubData;
  try {
    g.bufferSubData = (target, offset, data, from, length) => {
      const part = data as unknown as { subarray?: (from: number, to: number) => ArrayBufferView; length: number } | null;
      if (part === null || from === undefined || typeof part.subarray !== 'function') whole.call(gl, target, offset, data);
      else whole.call(gl, target, offset, part.subarray(from, length ? from + length : part.length));
    };
    g.__partial = true;
  } catch {
    /* a context that cannot be changed works as before */
  }
}
