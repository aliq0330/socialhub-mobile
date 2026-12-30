import { Asset } from 'expo-asset';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { CLOTH_PICTURE_PACKS, CLOTHES_PACKS, GAME_PACKS, HOMES_PACKS, HOMES_PICTURES, PORTRAIT_PACKS, RACING_PACKS, SHARED_VENUE_PACKS, STORE_PACKS, VENUE_PACKS, type PackRef } from './files';
import { PACK_HEAD_BYTES, packHeadSize, readPackIndex, type PackEntry, type PackIndex } from './pack';

/** Reads `length` bytes from `offset` of a pack. */
type Read = (offset: number, length: number) => Promise<ArrayBuffer>;

/** A picture on its way to the graphics card: an address the browser can load, or a file expo-gl reads itself. */
export interface PictureSource {
  uri: string;
  width: number;
  height: number;
  /** Frees the address (web); on phones the file stays in the cache for the next time. */
  release(): void;
}

interface OpenPack {
  index: PackIndex;
  hash: string;
  read: Read;
}

const WHOLE_PACK_MS = 15_000;

/** The whole pack in memory, for a short while: the way out when a part of it cannot be read alone. `given`: an answer that already brings all of it. */
function wholePack(uri: string): (offset: number, length: number, given?: Response) => Promise<ArrayBuffer> {
  let whole: Promise<ArrayBuffer> | null = null;
  return async (offset, length, given) => {
    if (!whole) {
      const mine = (given ? Promise.resolve(given) : fetch(uri)).then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      });
      whole = mine;
      const forget = () => {
        if (whole === mine) whole = null;
      };
      mine.then(() => setTimeout(forget, WHOLE_PACK_MS), forget);
    } else void given?.body?.cancel().catch(() => undefined);
    return (await whole).slice(offset, offset + length);
  };
}

/** The web asks the server for the part it needs; a server without ranges sends everything once. */
function webReader(uri: string): Read {
  const whole = wholePack(uri);
  let ranges = true;
  return async (offset, length) => {
    if (ranges) {
      const res = await fetch(uri, { headers: { Range: `bytes=${offset}-${offset + length - 1}` } });
      if (res.status === 206) return res.arrayBuffer();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // everything came: asking a second time would load the pack twice at once
      ranges = false;
      return whole(offset, length, res);
    }
    return whole(offset, length);
  };
}

/** The phone reads the part it needs from the file. */
function fileReader(uri: string): Read {
  const whole = wholePack(uri);
  return async (offset, length) => {
    try {
      const handle = new File(uri).open(FileMode.ReadOnly);
      try {
        handle.offset = offset;
        const b = handle.readBytesSync(length);
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
      } finally {
        handle.close();
      }
    } catch {
      return whole(offset, length);
    }
  };
}

const cacheDir = () => new Directory(Paths.cache, 'packs');
let cacheReady = false;

/** Makes the cache folder and throws away the pictures of packs that an update has replaced, once per start. */
function prepareCache(): void {
  if (cacheReady) return;
  cacheReady = true;
  const dir = cacheDir();
  dir.create({ intermediates: true, idempotent: true });
  const current = new Set([...Object.values(VENUE_PACKS), ...SHARED_VENUE_PACKS, ...CLOTHES_PACKS, ...CLOTH_PICTURE_PACKS, ...PORTRAIT_PACKS, ...RACING_PACKS, ...HOMES_PACKS, ...HOMES_PICTURES, ...STORE_PACKS, ...Object.values(GAME_PACKS).flat()].map((ref) => Asset.fromModule(ref).hash));
  for (const f of dir.list()) if (f instanceof File && !current.has(f.name.split('-')[0]!)) f.delete();
}

const writing = new Map<string, Promise<string>>();

/** expo-gl decodes pictures from files only and the audio player plays files, so such a part of a pack becomes a file in the cache; it is written once per version of the pack. */
function cachedFile(p: OpenPack, e: PackEntry, type: string): Promise<string> {
  const name = `${p.hash}-${e.offset}.${type}`;
  let job = writing.get(name);
  if (!job) {
    job = (async () => {
      try {
        prepareCache();
      } catch {
        // an old picture that cannot be deleted does no harm
      }
      const file = new File(cacheDir(), name);
      if (!file.exists || file.size !== e.bytes) await file.write(new Uint8Array(await p.read(e.offset, e.bytes)));
      return file.uri;
    })().finally(() => writing.delete(name));
    writing.set(name, job);
  }
  return job;
}

const opened = new Map<PackRef, Promise<OpenPack>>();

function open(ref: PackRef): Promise<OpenPack> {
  let p = opened.get(ref);
  if (!p) {
    p = (async () => {
      const asset = Asset.fromModule(ref);
      const web = Platform.OS === 'web';
      if (!web) await asset.downloadAsync();
      const uri = asset.localUri ?? asset.uri;
      const read = web ? webReader(uri) : fileReader(uri);
      let head = await read(0, PACK_HEAD_BYTES);
      const size = packHeadSize(head);
      if (size > head.byteLength) head = await read(0, size);
      return { index: readPackIndex(head), hash: asset.hash ?? asset.name, read };
    })();
    opened.set(ref, p);
    p.catch(() => opened.delete(ref)); // the next try starts again
  }
  return p;
}

async function find(packs: readonly PackRef[], name: string): Promise<{ pack: OpenPack; entry: PackEntry }> {
  const all = await Promise.allSettled(packs.map(open));
  for (const o of all) {
    const entry = o.status === 'fulfilled' ? o.value.index.get(name) : undefined;
    if (o.status === 'fulfilled' && entry) return { pack: o.value, entry };
  }
  const failed = all.find((o) => o.status === 'rejected');
  throw failed ? failed.reason : new Error(`${name} is in no pack (node tools/packs.mjs)`);
}

/** A file of a pack, by its name in the group's folder ('models/oak.glb'). `packs`: where it may be. */
export async function packedBytes(packs: readonly PackRef[], name: string): Promise<ArrayBuffer> {
  const { pack, entry } = await find(packs, name);
  return pack.read(entry.offset, entry.bytes);
}

export async function packedPicture(packs: readonly PackRef[], name: string): Promise<PictureSource> {
  const { pack, entry } = await find(packs, name);
  const { width, height } = entry;
  const type = name.endsWith('.png') ? 'png' : name.endsWith('.webp') ? 'webp' : 'jpg';
  if (Platform.OS === 'web') {
    const uri = URL.createObjectURL(new Blob([await pack.read(entry.offset, entry.bytes)], { type: type === 'jpg' ? 'image/jpeg' : `image/${type}` }));
    return { uri, width, height, release: () => URL.revokeObjectURL(uri) };
  }
  return { uri: await cachedFile(pack, entry, type), width, height, release: () => undefined };
}

/** A sound (.m4a) of a pack as an address the audio player can play. */
export async function packedSound(packs: readonly PackRef[], name: string): Promise<{ uri: string; release(): void }> {
  const { pack, entry } = await find(packs, name);
  if (Platform.OS === 'web') {
    const uri = URL.createObjectURL(new Blob([await pack.read(entry.offset, entry.bytes)], { type: 'audio/mp4' }));
    return { uri, release: () => URL.revokeObjectURL(uri) };
  }
  return { uri: await cachedFile(pack, entry, 'm4a'), release: () => undefined };
}
