import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useCallback } from 'react';

import { translate } from '../../../core/i18n/translate.ts';
import { messageTypeForMime, validateFile } from '../domain/validation';
import { chatError } from '../errors';
import type { PickedFile } from '../types';

export type PickResult = { ok: true; file: PickedFile; type: 'image' | 'video' | 'audio' | 'file' } | { ok: false; message: string } | null;

const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime',
  m4a: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', pdf: 'application/pdf', txt: 'text/plain', zip: 'application/zip',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const mimeFromName = (name: string): string | null => EXT_MIME[name.split('?')[0]?.split('.').pop()?.toLowerCase() ?? ''] ?? null;

/** Real size of a local file, for pickers that do not report one. 0 when it cannot be read. */
export async function sizeOfUri(uri: string): Promise<number> {
  try {
    return (await (await fetch(uri)).blob()).size;
  } catch {
    return 0;
  }
}

async function withSize(file: PickedFile): Promise<PickedFile> {
  return file.size > 0 ? file : { ...file, size: await sizeOfUri(file.uri) };
}

/** Validates a picked file against the same type and size rules the server enforces. */
function accept(file: PickedFile): PickResult {
  const type = messageTypeForMime(file.mime);
  if (!type) return { ok: false, message: chatError('unsupported_type').message };
  const problem = validateFile(type, file);
  if (problem) return { ok: false, message: chatError(problem).message };
  return { ok: true, file, type };
}

function fromAsset(asset: ImagePicker.ImagePickerAsset): PickedFile {
  const fallbackName = asset.type === 'video' ? 'video.mp4' : 'photo.jpg';
  const name = asset.fileName ?? asset.uri.split('/').pop() ?? fallbackName;
  return {
    uri: asset.uri,
    name,
    mime: asset.mimeType ?? mimeFromName(name) ?? (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
    size: asset.fileSize ?? 0,
    width: asset.width,
    height: asset.height,
    durationMs: asset.duration ?? undefined,
  };
}

/** Library, camera and file pickers. Permission refusals come back as a readable message. */
export function useMediaPicker() {
  const library = useCallback(async (): Promise<PickResult> => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return { ok: false, message: translate('messages.attach.permissionPhotos') };
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, exif: false, allowsMultipleSelection: false });
      const asset = result.canceled ? null : result.assets[0];
      return asset ? accept(await withSize(fromAsset(asset))) : null;
    } catch {
      return { ok: false, message: translate('messages.attach.pickFailed') };
    }
  }, []);

  const camera = useCallback(async (): Promise<PickResult> => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { ok: false, message: translate('messages.attach.permissionCamera') };
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, exif: false });
      const asset = result.canceled ? null : result.assets[0];
      return asset ? accept(await withSize(fromAsset(asset))) : null;
    } catch {
      return { ok: false, message: translate('messages.attach.pickFailed') };
    }
  }, []);

  const file = useCallback(async (): Promise<PickResult> => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return null;
      const mime = asset.mimeType ?? mimeFromName(asset.name) ?? 'application/octet-stream';
      return accept(await withSize({ uri: asset.uri, name: asset.name, mime, size: asset.size ?? 0 }));
    } catch {
      return { ok: false, message: translate('messages.attach.pickFailed') };
    }
  }, []);

  return { library, camera, file };
}
