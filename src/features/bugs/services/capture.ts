import { NativeModules, TurboModuleRegistry } from 'react-native';

/** A picture of the whole screen as a file, or null when this app build cannot make one. */
export async function takePicture(): Promise<string | null> {
  // loaded only when its native part is there: an app built before it was added sends the report without a picture
  if (!TurboModuleRegistry.get('RNViewShot') && !(NativeModules as Record<string, unknown>).RNViewShot) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { captureScreen } = require('react-native-view-shot') as typeof import('react-native-view-shot');
  return captureScreen({ format: 'jpg', quality: 0.9, result: 'tmpfile' });
}
