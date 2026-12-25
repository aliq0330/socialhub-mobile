/**
 * Rules for the photos people send (docs/DATA-USE.md). Pure: relative imports only, so `node --test` can load it.
 *
 * A photo is stored twice: the photo itself (at most `PHOTO_SIDE.full`) and a small copy for lists. That a small copy exists is said by
 * the photo's own file name: `<id>.jpgl` ("large") has a copy `<id>.jpgs` ("small") beside it, a photo stored before 2026-12-25 or too
 * small to need one keeps `<id>.jpg`. So the database keeps one path, and whoever may read the photo may read its copy (same folder).
 */

/** Longest side in pixels. */
export const PHOTO_SIDE = { full: 1920, small: 800, face: 512, cover: 1440 } as const;

/** A drawing or screenshot (PNG, WebP) that needs no resizing is left as it is up to this size. */
const LIGHT_BYTES = 700 * 1024;

export interface PhotoFacts {
  mime: string;
  /** 0 when not known. */
  size: number;
  width?: number;
  height?: number;
}

/** The side to shrink, or null when the photo is small enough (or its size is not known). */
export function shrinkTo(width: number, height: number, max: number): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

/**
 * What to do with a picked photo: null = send it as it is. PNG and WebP may be see-through, so they become WebP (PNG in a browser, where
 * not every one writes WebP); everything else is always written again as JPEG: the server takes no HEIC, and the copy carries no place or
 * camera data.
 */
export function photoPlan(photo: PhotoFacts, max: number, web: boolean): { resize: ReturnType<typeof shrinkTo>; mime: 'image/jpeg' | 'image/webp' | 'image/png' } | null {
  const mime = photo.mime.toLowerCase();
  if (!mime.startsWith('image/')) return null;
  const resize = shrinkTo(photo.width ?? 0, photo.height ?? 0, max);
  const seeThrough = mime === 'image/png' || mime === 'image/webp';
  if (seeThrough && photo.width && photo.height && !resize && photo.size > 0 && photo.size <= LIGHT_BYTES) return null;
  return { resize, mime: seeThrough ? (web ? 'image/png' : 'image/webp') : 'image/jpeg' };
}

const LARGE = /\.(jpe?g|png|webp)l$/;

/** The extension of a photo that has a small copy beside it. */
export const largeExtension = (extension: string): string => `${extension}l`;
export const hasSmallCopy = (path: string): boolean => LARGE.test(path);
/** Where the small copy of a photo is; the photo itself when it has none. */
export const smallPathOf = (path: string): string => (hasSmallCopy(path) ? `${path.slice(0, -1)}s` : path);

/** Every file that belongs to these: a deleted photo takes its small copy with it. */
export function withSmallCopies<T extends { path: string }>(files: readonly T[]): T[] {
  return files.flatMap((f) => (hasSmallCopy(f.path) ? [f, { ...f, path: smallPathOf(f.path) }] : [f]));
}

/** Files never change under their name, so a phone and everything on the way may keep them. */
export const KEEP_HEADER = { 'cache-control': 'max-age=31536000' } as const;

/**
 * Under which name a phone keeps a picture. A signed address carries a new token every hour; the file behind it is the same one, so the
 * token is left out. Null for anything that did not come over the network (a local file, a picture of the app).
 */
export function photoCacheKey(uri: string): string | null {
  return /^https?:\/\//.test(uri) ? (uri.split('?')[0] ?? uri) : null;
}
