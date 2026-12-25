import { Platform } from 'react-native';

import { photoPlan, PHOTO_SIDE, type PhotoFacts } from './photoRules.ts';

interface LocalPhoto extends PhotoFacts {
  uri: string;
}

/** Size of a local file in bytes, 0 when it cannot be read. */
async function bytesOf(uri: string): Promise<number> {
  try {
    if (Platform.OS !== 'web' && uri.startsWith('file:')) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { File } = require('expo-file-system') as typeof import('expo-file-system');
      return new File(uri).size ?? 0;
    }
    return (await (await fetch(uri)).blob()).size;
  } catch {
    return 0;
  }
}

async function rewrite(photo: LocalPhoto, max: number, compress: number): Promise<LocalPhoto | null> {
  const plan = photoPlan(photo, max, Platform.OS === 'web');
  if (!plan) return null;
  // Loaded when it is needed: an installed app without this module still sends the photo as it is.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { ImageManipulator, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
  const edit = ImageManipulator.manipulate(photo.uri);
  if (plan.resize) edit.resize(plan.resize);
  let image = await edit.renderAsync();
  // The picker did not say how large it is: look at the picture itself.
  const later = photo.width && photo.height ? null : photoPlan({ ...photo, width: image.width, height: image.height }, max, false)?.resize;
  if (later) {
    const again = ImageManipulator.manipulate(image).resize(later);
    const smaller = await again.renderAsync();
    image.release();
    again.release();
    image = smaller;
  }
  const format = plan.mime === 'image/jpeg' ? SaveFormat.JPEG : plan.mime === 'image/png' ? SaveFormat.PNG : SaveFormat.WEBP;
  const saved = await image.saveAsync({ format, compress });
  // A decoded photo is large; ten of them must not wait for the garbage collector.
  image.release();
  edit.release();
  return { uri: saved.uri, mime: plan.mime, width: saved.width, height: saved.height, size: await bytesOf(saved.uri) };
}

/**
 * A picked photo made ready to send: at most `max` pixels on its longest side, in a format the server takes, without place or camera data
 * when it was written again. A photo that is light enough, a video, or one that cannot be worked on comes back as it was.
 */
export async function preparePhoto<T extends LocalPhoto>(photo: T, max: number = PHOTO_SIDE.full): Promise<T> {
  try {
    const made = await rewrite(photo, max, 0.8);
    if (!made || made.size <= 0) return photo;
    // A drawing can grow when it is written again; a photo is always taken as the copy, which carries no place data.
    const grown = made.mime !== 'image/jpeg' && made.width === photo.width && photo.size > 0 && made.size >= photo.size;
    return grown ? photo : { ...photo, ...made };
  } catch {
    return photo;
  }
}

/** The small copy for lists; null when the photo is already that small or no copy can be made (the lists then show the photo itself). */
export async function smallCopy(photo: LocalPhoto): Promise<{ uri: string; mimeType: string } | null> {
  try {
    if (photo.width && photo.height && Math.max(photo.width, photo.height) <= PHOTO_SIDE.small) return null;
    const made = await rewrite({ ...photo, size: 0 }, PHOTO_SIDE.small, 0.72);
    return made && made.size > 0 && (photo.size <= 0 || made.size < photo.size) ? { uri: made.uri, mimeType: made.mime } : null;
  } catch {
    return null;
  }
}
