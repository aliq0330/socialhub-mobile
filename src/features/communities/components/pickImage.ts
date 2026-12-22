import * as ImagePicker from 'expo-image-picker';

import type { CommunityImage } from '../types';

/** The bucket refuses anything larger. */
const MAX_BYTES = 8 * 1024 * 1024;

/** A picture from the library: `null` when nothing was picked, `invalid` when it is too large or of another kind. */
export async function pickCommunityImage(aspect: [number, number]): Promise<CommunityImage | 'invalid' | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect, quality: 0.8, exif: false });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const mimeType = asset.mimeType ?? 'image/jpeg';
  if ((asset.fileSize ?? 0) > MAX_BYTES || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return 'invalid';
  return { uri: asset.uri, mimeType };
}
