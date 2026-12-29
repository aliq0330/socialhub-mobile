import { Asset } from 'expo-asset';
import { Platform } from 'react-native';

/** A bundled file that can be read: `localUri` is an address on the web and a real file on a phone (expo-gl decodes pictures from files only). */
export interface BundledFile {
  localUri: string;
  width: number | null;
  height: number | null;
}

const open = new Map<number, Promise<BundledFile>>();

/**
 * What `require` gives for a picture, a model or a sound, as a file. In an Android build of our own (not Expo Go, not an update) a bundled picture is a
 * resource of the app: `Asset` calls it "downloaded" and gives only the resource's name, which expo-gl cannot open, so the avatars were black there
 * (docs/ANDROID-EMULATOR.md). A fresh `Asset` with the same name makes the system copy it into the cache once.
 */
export function bundledFile(ref: number): Promise<BundledFile> {
  let p = open.get(ref);
  if (!p) {
    p = (async () => {
      let asset = Asset.fromModule(ref);
      const { width, height } = asset;
      await asset.downloadAsync();
      const at = asset.localUri ?? asset.uri;
      if (Platform.OS === 'android' && (!at.startsWith('file://') || at.startsWith('file:///android_res/'))) {
        asset = new Asset({ name: asset.name, type: asset.type, hash: asset.hash, uri: asset.uri });
        await asset.downloadAsync();
      }
      return { localUri: asset.localUri ?? asset.uri, width: width ?? asset.width, height: height ?? asset.height };
    })();
    open.set(ref, p);
    p.catch(() => open.delete(ref)); // the next try starts again
  }
  return p;
}
