import { Directory, File, Paths } from 'expo-file-system';
import { Image, Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import type { Files } from './scene';

/** The trial's pages and files lie on the app's web site (`public/engines/`), not in the app: nobody else has to download them. */
export const ENGINES_SITE = (process.env.EXPO_PUBLIC_ENGINES_URL?.trim() || 'https://aliq0330.github.io/socialhub-mobile/engines').replace(/\/+$/, '');
/** Another number after the files have changed: the phone fetches them again. */
const FOLDER = 'engines-1'; // i18n-ignore: folder name

async function onPhone(name: string): Promise<File> {
  const dir = new Directory(Paths.cache, FOLDER);
  dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, name);
  if (file.exists && (file.size ?? 0) > 0) return file;
  // under another name until all of it is here
  const part = new File(dir, `${name}.part`);
  const got = await File.downloadFileAsync(`${ENGINES_SITE}/files/${name}`, part, { idempotent: true });
  await got.move(file);
  return new File(dir, name);
}
const sizeOf = (uri: string): Promise<{ width: number; height: number }> => new Promise((done, fail) => Image.getSize(uri, (width, height) => done({ width, height }), fail));

/** The same files as the web pages use; on a phone expo-gl reads a picture from its file itself. */
export const engineFiles: Files = {
  async model(name) {
    const bytes = Platform.OS === 'web' ? await (await fetch(`${ENGINES_SITE}/files/${name}`)).arrayBuffer() : await (await onPhone(name)).arrayBuffer();
    const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
    if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative'; // i18n-ignore: user-agent string GLTFLoader reads, never shown
    return new Promise((done, fail) => new GLTFLoader().parse(bytes, '', done, fail));
  },
  async picture(name) {
    let t: THREE.Texture;
    if (Platform.OS === 'web') t = await new THREE.TextureLoader().loadAsync(`${ENGINES_SITE}/files/${name}`);
    else {
      const { uri } = await onPhone(name);
      t = new THREE.Texture();
      (t as unknown as { isDataTexture: boolean }).isDataTexture = true;
      (t as unknown as { image: unknown }).image = { data: { localUri: uri }, ...(await sizeOf(uri)) };
    }
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  },
};
