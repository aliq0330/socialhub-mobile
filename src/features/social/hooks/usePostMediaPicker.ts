import * as ImagePicker from 'expo-image-picker';
import { useCallback } from 'react';

import { preparePhoto } from '@/shared/media';

import { translate } from '../../../core/i18n/translate.ts';
import type { PickedMedia } from '../types';

export type MediaPick = { ok: true; files: PickedMedia[] } | { ok: false; message: string } | null;

const EXT_MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime' };
const mimeFromName = (name: string): string | null => EXT_MIME[name.split('?')[0]?.split('.').pop()?.toLowerCase() ?? ''] ?? null;

async function sizeOfUri(uri: string): Promise<number> {
  try {
    return (await (await fetch(uri)).blob()).size;
  } catch {
    return 0;
  }
}

async function fromAsset(asset: ImagePicker.ImagePickerAsset): Promise<PickedMedia> {
  const video = asset.type === 'video';
  const name = asset.fileName ?? asset.uri.split('/').pop() ?? (video ? 'video.mp4' : 'photo.jpg');
  const file: PickedMedia = {
    uri: asset.uri,
    name,
    mime: asset.mimeType ?? mimeFromName(name) ?? (video ? 'video/mp4' : 'image/jpeg'),
    size: asset.fileSize && asset.fileSize > 0 ? asset.fileSize : await sizeOfUri(asset.uri),
    width: asset.width,
    height: asset.height,
    durationMs: asset.duration ?? undefined,
  };
  return video ? file : preparePhoto(file);
}

/** Library and camera for post photos and videos. A refused permission comes back as a readable message. */
export function usePostMediaPicker() {
  const library = useCallback(async (kind: 'photo' | 'video', remaining: number): Promise<MediaPick> => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return { ok: false, message: translate('posts.compose.permissionPhotos') };
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: kind === 'photo' ? ['images'] : ['videos'],
        allowsMultipleSelection: kind === 'photo' && remaining > 1,
        selectionLimit: kind === 'photo' ? Math.max(1, remaining) : 1,
        quality: 0.8,
        exif: false,
      });
      if (result.canceled) return null;
      return { ok: true, files: await Promise.all(result.assets.map(fromAsset)) };
    } catch {
      return { ok: false, message: translate('posts.compose.pickFailed') };
    }
  }, []);

  const camera = useCallback(async (kind: 'photo' | 'video'): Promise<MediaPick> => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { ok: false, message: translate('posts.compose.permissionCamera') };
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: kind === 'photo' ? ['images'] : ['videos'], quality: 0.8, exif: false });
      if (result.canceled) return null;
      return { ok: true, files: await Promise.all(result.assets.map(fromAsset)) };
    } catch {
      return { ok: false, message: translate('posts.compose.pickFailed') };
    }
  }, []);

  return { library, camera };
}
