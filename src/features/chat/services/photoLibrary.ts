import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import type { ImageProps } from 'expo-image';

import { translate } from '../../../core/i18n/translate.ts';
import { shrinkTo } from '../domain/attachPanel';
import { acceptFile, mimeFromName, type PickResult } from './pickedFiles';

/**
 * The phone's own photos, for the grid in the attachment panel. The three native modules are loaded defensively: an installed app that
 * lacks one of them shows the panel without the grid instead of crashing. There is no photo library on the web, and Expo Go on
 * Android gives no access to it (its permission call throws): both answer `unavailable` and the system picker is used.
 */
function load<T>(read: () => T): T | null {
  if (Platform.OS === 'web') return null;
  try {
    return read();
  } catch {
    return null;
  }
}

/* eslint-disable @typescript-eslint/no-require-imports */
const media = load(() => require('expo-media-library') as typeof import('expo-media-library'));
const manipulator = load(() => require('expo-image-manipulator') as typeof import('expo-image-manipulator'));
/** Draws a library photo by its id at the size of its cell. */
export const LibraryImage: ComponentType<ImageProps> | null = load(() => (require('expo-image') as typeof import('expo-image')).Image);
/* eslint-enable @typescript-eslint/no-require-imports */

/** `ask`: the system question was not shown yet. `blocked`: only the phone's settings can change it. `limited`: only the photos the person chose. */
export type LibraryAccess = 'unavailable' | 'ask' | 'blocked' | 'limited' | 'all';

export interface LibraryPhoto {
  id: string;
  name: string | null;
  video: boolean;
  width: number;
  height: number;
  durationMs: number | null;
  takenAt: number | null;
}

type Permission = Awaited<ReturnType<typeof import('expo-media-library').getPermissionsAsync>>;
const accessOf = (p: Permission): LibraryAccess => (p.granted || p.accessPrivileges === 'limited' ? (p.accessPrivileges === 'limited' ? 'limited' : 'all') : p.canAskAgain ? 'ask' : 'blocked');

export async function libraryAccess(ask = false): Promise<LibraryAccess> {
  if (!media || !LibraryImage || !manipulator) return 'unavailable';
  try {
    return accessOf(await (ask ? media.requestPermissionsAsync(false, ['photo', 'video']) : media.getPermissionsAsync(false, ['photo', 'video'])));
  } catch {
    return 'unavailable';
  }
}

/** The system's sheet for choosing which photos the app may see (iOS 14+, Android 14+). */
export async function chooseVisiblePhotos(): Promise<void> {
  await media?.presentPermissionsPicker(['photo', 'video']);
}

/** Newest first. */
export async function libraryPage(offset: number, limit: number): Promise<LibraryPhoto[]> {
  if (!media) return [];
  const rows = await new media.Query()
    .within(media.AssetField.MEDIA_TYPE, [media.MediaType.IMAGE, media.MediaType.VIDEO])
    .orderBy({ key: media.AssetField.CREATION_TIME, ascending: false })
    .offset(offset)
    .limit(limit)
    .exeForMetadata();
  return rows.map((a) => ({
    id: a.id,
    name: a.filename,
    video: a.mediaType === media.MediaType.VIDEO,
    width: a.width ?? 0,
    height: a.height ?? 0,
    durationMs: a.duration,
    takenAt: a.creationTime,
  }));
}

/** Calls back when photos were added, removed or made visible. */
export function onLibraryChange(listener: () => void): () => void {
  const subscription = media?.addListener(() => listener());
  return () => subscription?.remove();
}

/**
 * The file behind a photo, ready to send. A photo is written again as a JPEG of at most `MAX_PHOTO_SIDE`: iPhones store HEIC, which
 * the server does not take, and the copy carries no place or camera data. PNG and WebP (screenshots, stickers) keep their format,
 * a video goes as it is.
 */
export async function openPhoto(photo: LibraryPhoto): Promise<PickResult> {
  try {
    if (!media || !manipulator) throw new Error('no library');
    // iOS puts its own data after a # in the address of a video
    const uri = (await new media.Asset(photo.id).getUri()).split('#')[0]!;
    const name = photo.name ?? uri.split('/').pop() ?? (photo.video ? 'video.mp4' : 'photo.jpg');
    const mime = mimeFromName(name) ?? mimeFromName(uri);
    const size = { width: photo.width || undefined, height: photo.height || undefined };
    if (photo.video) return await acceptFile({ uri, name, mime: mime ?? 'video/mp4', size: 0, ...size, durationMs: photo.durationMs ?? undefined });
    if (mime === 'image/png' || mime === 'image/webp') return await acceptFile({ uri, name, mime, size: 0, ...size });
    const edit = manipulator.ImageManipulator.manipulate(uri);
    const smaller = shrinkTo(photo.width, photo.height);
    if (smaller) edit.resize(smaller);
    const image = await edit.renderAsync();
    const saved = await image.saveAsync({ format: manipulator.SaveFormat.JPEG, compress: 0.8 });
    // A decoded photo is large; ten of them must not wait for the garbage collector.
    image.release();
    edit.release();
    return await acceptFile({ uri: saved.uri, name: `${name.replace(/\.[^.]+$/, '')}.jpg`, mime: 'image/jpeg', size: 0, width: saved.width, height: saved.height });
  } catch {
    return { ok: false, message: translate('messages.attach.pickFailed') };
  }
}
