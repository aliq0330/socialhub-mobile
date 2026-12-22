import { Asset } from 'expo-asset';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { SHARED_PACKS, VENUE_PACKS, type PackRef } from './assets';
import { PACK_HEAD_BYTES, packHeadSize, readPackIndex, type PackEntry, type PackIndex } from './pack';

/** Reads `length` bytes from `offset` of a pack. */
type Read = (offset: number, length: number) => Promise<ArrayBuffer>;

/** A picture on its way to the graphics card: an address the browser can load, or a file expo-gl reads itself. */
export interface PictureSource {
  uri: string;
  width: number;
  height: number;
  /** Frees the address (web); files stay in the cache for the next visit. */
  release(): void;
}

export interface OpenPack {
  index: PackIndex;
  bytes(name: string): Promise<ArrayBuffer>;
  picture(name: string): Promise<PictureSource>;
  close(): void;
}

/** The whole pack in memory: the way out when a part of it cannot be read alone. */
function wholePack(uri: string): Read {
  let whole: Promise<ArrayBuffer> | null = null;
  return async (offset, length) => {
    whole ??= fetch(uri).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    });
    return (await whole).slice(offset, offset + length);
  };
}

/** The web asks the server for the part it needs; a server without ranges sends everything once. */
function webReader(uri: string): Read {
  const whole = wholePack(uri);
  let ranges = true;
  return async (offset, length) => {
    if (ranges) {
      const res = await fetch(uri, { headers: { Range: `bytes=${offset}-${offset + length - 1}` } }).catch(() => null);
      if (res?.status === 206) return res.arrayBuffer();
      ranges = false;
    }
    return whole(offset, length);
  };
}

/** The phone reads the part it needs from the file. */
function fileReader(uri: string): { read: Read; close(): void } {
  const whole = wholePack(uri);
  try {
    const handle = new File(uri).open(FileMode.ReadOnly);
    return {
      read: async (offset, length) => {
        try {
          // in one go: several files of a pack are asked for at the same time, and they share the handle's position
          handle.offset = offset;
          const b = handle.readBytesSync(length);
          return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
        } catch {
          return whole(offset, length);
        }
      },
      close: () => handle.close(),
    };
  } catch {
    return { read: whole, close: () => undefined };
  }
}

const cacheDir = () => new Directory(Paths.cache, 'venues');
let tidied = false;

/** Pictures of packs that an update has replaced are thrown away, once per start. */
function tidyCache(): void {
  if (tidied) return;
  tidied = true;
  try {
    const dir = cacheDir();
    dir.create({ intermediates: true, idempotent: true });
    const current = new Set([...Object.values(VENUE_PACKS), ...SHARED_PACKS].map((ref) => Asset.fromModule(ref).hash));
    for (const f of dir.list()) if (f instanceof File && !current.has(f.name.split('-')[0]!)) f.delete();
  } catch {
    // the cache is only a help
  }
}

/** expo-gl decodes pictures from files only, so a pack's picture becomes a file in the cache; it is written once per version of the pack. */
async function cachedPicture(hash: string, e: PackEntry, read: Read): Promise<string> {
  const file = new File(cacheDir(), `${hash}-${e.offset}.jpg`);
  if (!file.exists || file.size !== e.bytes) await file.write(new Uint8Array(await read(e.offset, e.bytes)));
  return file.uri;
}

export async function openPack(ref: PackRef): Promise<OpenPack> {
  const asset = Asset.fromModule(ref);
  const web = Platform.OS === 'web';
  if (!web) {
    await asset.downloadAsync();
    tidyCache();
  }
  const uri = asset.localUri ?? asset.uri;
  const { read, close } = web ? { read: webReader(uri), close: () => undefined } : fileReader(uri);
  let head = await read(0, PACK_HEAD_BYTES);
  const size = packHeadSize(head);
  if (size > head.byteLength) head = await read(0, size);
  const index = readPackIndex(head);
  const entry = (name: string): PackEntry => {
    const e = index.get(name);
    if (!e) throw new Error(`${name} is not in the pack`);
    return e;
  };
  return {
    index,
    bytes: (name) => {
      const e = entry(name);
      return read(e.offset, e.bytes);
    },
    picture: async (name) => {
      const e = entry(name);
      if (web) {
        const url = URL.createObjectURL(new Blob([await read(e.offset, e.bytes)], { type: 'image/jpeg' }));
        return { uri: url, width: e.width, height: e.height, release: () => URL.revokeObjectURL(url) };
      }
      return { uri: await cachedPicture(asset.hash ?? asset.name, e, read), width: e.width, height: e.height, release: () => undefined };
    },
    close,
  };
}
