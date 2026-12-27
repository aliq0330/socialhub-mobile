import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useCallback } from 'react';

import { translate } from '../../../core/i18n/translate.ts';
import { MAX_PICKS } from '../domain/attachPanel';
import { kindOfPicked } from '../domain/validation';
import { acceptFile, mimeFromName, type PickResult } from '../services/pickedFiles';
import type { PickedFile } from '../types';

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

const refused = (message: string): PickResult[] => [{ ok: false, message }];

/**
 * The system's own library, camera and file pickers. What was picked comes back in order, a file that cannot be sent and a refused
 * permission as a readable message, a cancelled picker as an empty list.
 */
export function useMediaPicker() {
  const library = useCallback(async (): Promise<PickResult[]> => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return refused(translate('messages.attach.permissionPhotos'));
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, exif: false, allowsMultipleSelection: true, orderedSelection: true, selectionLimit: MAX_PICKS });
      const picked: PickResult[] = [];
      for (const asset of result.canceled ? [] : result.assets.slice(0, MAX_PICKS)) picked.push(await acceptFile(fromAsset(asset)));
      return picked;
    } catch {
      return refused(translate('messages.attach.pickFailed'));
    }
  }, []);

  const camera = useCallback(async (): Promise<PickResult[]> => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return refused(translate('messages.attach.permissionCamera'));
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, exif: false });
      const asset = result.canceled ? null : result.assets[0];
      return asset ? [await acceptFile(fromAsset(asset))] : [];
    } catch {
      return refused(translate('messages.attach.pickFailed'));
    }
  }, []);

  const file = useCallback(async (): Promise<PickResult[]> => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return [];
      return [await acceptFile({ uri: asset.uri, name: asset.name, mime: kindOfPicked(asset.mimeType, asset.name), size: asset.size ?? 0 })];
    } catch {
      return refused(translate('messages.attach.pickFailed'));
    }
  }, []);

  return { library, camera, file };
}
