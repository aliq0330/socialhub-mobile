import * as ImagePicker from 'expo-image-picker';

import { PHOTO_SIDE, preparePhoto } from '@/shared/media';

import type { CommunityImage } from '../types';

/** The bucket refuses anything larger. */
const MAX_BYTES = 8 * 1024 * 1024;

/** A picture from the library: `null` when nothing was picked, `invalid` when it is too large or of another kind. */
export async function pickCommunityImage(aspect: [number, number]): Promise<CommunityImage | 'invalid' | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect, quality: 0.8, exif: false });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  // A logo is as wide as it is high, a cover is not.
  const max = aspect[0] === aspect[1] ? PHOTO_SIDE.face : PHOTO_SIDE.cover;
  const { uri, mime: mimeType, size } = await preparePhoto({ uri: asset.uri, mime: asset.mimeType ?? 'image/jpeg', size: asset.fileSize ?? 0, width: asset.width, height: asset.height }, max);
  if (size > MAX_BYTES || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return 'invalid';
  return { uri, mimeType };
}
