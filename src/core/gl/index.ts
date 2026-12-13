import AsyncStorage from '@react-native-async-storage/async-storage';

import { markBoot } from '@/core/diagnostics';
import { translate } from '@/core/i18n';

import { WebGL2UnsupportedError, glVersionString, hasWebGL2, type GlLike } from './webgl2';

export { WebGL2UnsupportedError, glVersionString, hasWebGL2, isWebGL2Unsupported, type GlLike } from './webgl2';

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
