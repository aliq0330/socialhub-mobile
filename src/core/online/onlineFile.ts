import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { PictureSource } from '@/core/packs';

import { addressOf, storedName } from './address';
import { ONLINE_FILES, type OnlineFile } from './files';
import { createLine, createShared, withPatience } from './patience';

/** A few files at once: a room full of people would otherwise ask for eighty together. */
const inLine = createLine(6);
const once = createShared<string>();

const folder = () => new Directory(Paths.cache, 'online');
let tidy = false;

/** Makes the folder and throws away files this version of the app no longer uses, once per start. */
function prepare(): void {
  if (tidy) return;
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  tidy = true;
  const used = new Set(Object.entries(ONLINE_FILES).map(([name, f]) => storedName(name, f)));
  for (const f of dir.list()) {
    try {
      if (f instanceof File && !used.has(f.name)) f.delete();
    } catch {
      // an old file that cannot be deleted does no harm
    }
  }
}

function fileOf(name: string): OnlineFile {
  const f = ONLINE_FILES[name];
  if (!f) throw new Error(`${name} is not on the file server (node tools/packs.mjs)`);
  return f;
}

/** The file on the phone, fetched the first time; the system may empty the cache, then it is fetched again. */
function onDisk(name: string): Promise<string> {
  const f = fileOf(name);
  return once(storedName(name, f), async () => {
    prepare();
    const file = new File(folder(), storedName(name, f));
    if (file.exists && file.size === f[1]) return file.uri;
    return inLine(() =>
      withPatience(async (signal) => {
        const got = await File.downloadFileAsync(addressOf(name, f), file, { idempotent: true, signal });
        // a line that broke off half way must not leave half a garment for ever
        if (got.size !== f[1]) {
          got.delete();
          throw new Error(`${name}: ${got.size} bytes instead of ${f[1]}`);
        }
        return got.uri;
      }),
    );
  });
}

export const isOnline = (name: string): boolean => name in ONLINE_FILES;

export async function onlineBytes(name: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') {
    const f = fileOf(name);
    return inLine(() =>
      withPatience(async (signal) => {
        const res = await fetch(addressOf(name, f), { signal });
        if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
        return res.arrayBuffer();
      }),
    );
  }
  return new File(await onDisk(name)).arrayBuffer();
}

/** A picture as an address: on the phone a file expo-gl reads itself, on the web one the browser has loaded. */
export async function onlinePicture(name: string): Promise<PictureSource> {
  const [, , width, height] = fileOf(name);
  if (Platform.OS !== 'web') return { uri: await onDisk(name), width, height, release: () => undefined };
  const uri = URL.createObjectURL(new Blob([await onlineBytes(name)], { type: name.endsWith('.png') ? 'image/png' : 'image/jpeg' }));
  return { uri, width, height, release: () => URL.revokeObjectURL(uri) };
}
