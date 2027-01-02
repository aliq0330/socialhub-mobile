import AsyncStorage from '@react-native-async-storage/async-storage';

import { markBoot } from '@/core/diagnostics';
import { translate } from '@/core/i18n';

import { WebGL2UnsupportedError, glVersionString, hasWebGL2, needsContextCheckWorkaround, sendOnlyTheChange, type GlLike } from './webgl2';

export { WebGL2UnsupportedError, glVersionString, hasWebGL2, isWebGL2Unsupported, needsContextCheckWorkaround, type GlLike } from './webgl2';

const UNSUPPORTED_KEY = 'gl-webgl2-unsupported';

/**
 * Call in every `onContextCreate` before `new THREE.WebGLRenderer(...)`. Records the driver version in the start-up trail and
 * throws a `WebGL2UnsupportedError` with a translated message when three.js could not use this context (so the view shows that
 * message instead of the app closing). Also remembers the answer on the device, so the 3D creator is not opened automatically
 * on a phone that cannot show it.
 */
export function assertWebGL2(gl: GlLike): void {
  const version = glVersionString(gl);
  if (hasWebGL2(gl)) {
    markBoot('gl:webgl2');
    void AsyncStorage.removeItem(UNSUPPORTED_KEY).catch(() => {});
    return;
  }
  markBoot(`gl:webgl1 ${version}`.trim());
  void AsyncStorage.setItem(UNSUPPORTED_KEY, version || 'webgl1').catch(() => {});
  throw new WebGL2UnsupportedError(translate('common.gl.webgl2Unsupported', { version: version || 'OpenGL ES 2' })); // i18n-ignore: technical API name, the same in every language
}

/** Whether a 3D view on this device already found no WebGL 2 (false when unknown or unreadable). */
export async function isWebGL2KnownUnsupported(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(UNSUPPORTED_KEY)) !== null;
  } catch {
    return false;
  }
}

/**
 * Runs `create` (the `new THREE.WebGLRenderer(...)` call) so that three.js accepts a real WebGL 2 context that only looks like
 * WebGL 1 to `instanceof` (see `needsContextCheckWorkaround`). three.js reads the global `WebGLRenderingContext` in exactly one
 * place, that check in the renderer's constructor; it is hidden for the length of the call only and always put back. Call
 * `assertWebGL2(gl)` first: a context that really is WebGL 1 is never let through.
 */
export function withWebGL2Context<T>(gl: GlLike, create: () => T): T {
  sendOnlyTheChange(gl);
  if (process.env.EXPO_PUBLIC_STORE_PICTURES === '1') return watched(made(gl, create));
  return made(gl, create);
}

/**
 * Only in a build made with EXPO_PUBLIC_STORE_PICTURES=1 (never a published one): the scenes a renderer drew stand in `globalThis.__drawn`, for
 * `tools/store-pictures`, which photographs the goods of the stores in the games' own scenes.
 */
function watched<T>(renderer: T): T {
  type Draws = { render(scene: object, camera: { isPerspectiveCamera?: boolean }): void };
  const r = renderer as unknown as Draws;
  const draw = r.render.bind(r);
  const g = globalThis as { __drawn?: { renderer: Draws; draw: Draws['render']; scenes: Map<object, object> } };
  g.__drawn = { renderer: r, draw, scenes: new Map() };
  r.render = (scene, camera) => {
    if (camera.isPerspectiveCamera) {
      const seen = g.__drawn!.renderer === r ? g.__drawn! : (g.__drawn = { renderer: r, draw, scenes: new Map() });
      seen.scenes.delete(scene); // the last one drawn stands last
      seen.scenes.set(scene, camera);
    }
    draw(scene, camera);
  };
  return renderer;
}

function made<T>(gl: GlLike, create: () => T): T {
  if (!needsContextCheckWorkaround(gl)) return create();
  markBoot('gl:webgl2-legacy-prototype');
  const g = globalThis as { WebGLRenderingContext?: unknown };
  const saved = g.WebGLRenderingContext;
  let hidden = false;
  try {
    g.WebGLRenderingContext = undefined;
    hidden = g.WebGLRenderingContext === undefined;
  } catch {
    hidden = false;
  }
  // Fallback when the global cannot be replaced: answer `instanceof WebGLRenderingContext` with false for this one context.
  let patched = false;
  if (!hidden && typeof saved === 'function') {
    try {
      Object.defineProperty(saved, Symbol.hasInstance, {
        configurable: true,
        value: (value: unknown) => value !== gl && Function.prototype[Symbol.hasInstance].call(saved, value),
      });
      patched = true;
    } catch {
      patched = false;
    }
  }
  try {
    return create();
  } finally {
    if (hidden) g.WebGLRenderingContext = saved;
    if (patched) delete (saved as unknown as Record<symbol, unknown>)[Symbol.hasInstance];
  }
}

export { PIXEL_BUDGET, classBelow, classOfChip, shareFor, type PhoneClass } from './phone';
export { knownChip, knownPhoneClass, phoneClass, phoneWasSlow } from './phoneMemory';
export { SAVING, lowPowerNow, useLowPower } from './lowPower';
export { memoryWarnings, memoryWasShort, onShortMemory } from './shortMemory';
export { useMemoryRelief } from './useMemoryRelief';
export { watchView, type ViewWatch } from './watch';
export { readRecords } from './records';
export { PARTS, asRules, mostOf, takeRules, type Part, type Parts, type ViewRecord } from './spent';
export { liveView, type LiveView } from './liveViews';
export { SceneView, holdScenes } from './SceneView';
export { onPictureAsked, pictureAsked } from './asked';
