import type { MediaKind, PickedMedia, PostVisibility } from '../types/index.ts';

// Defaults of `chat_limits` / the storage buckets in 20261223000000_social_posts.sql.
export const MAX_POST_CHARS = 2000;
export const MAX_COMMENT_CHARS = 1000;
export const MAX_PHOTOS = 4;
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const IMAGE_MIMES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const VIDEO_MIMES: readonly string[] = ['video/mp4', 'video/quicktime'];
export const BUCKET_FOR: Record<MediaKind, string> = { image: 'post-images', video: 'post-videos' };

export type MediaProblem = 'unsupported_type' | 'file_too_large' | 'empty_file';
export type PostProblem = 'empty_post' | 'too_long' | 'too_many_files' | 'mixed_media' | 'community_required';

export function mediaKind(mime: string): MediaKind | null {
  const m = mime.toLowerCase();
  if (IMAGE_MIMES.includes(m)) return 'image';
  if (VIDEO_MIMES.includes(m)) return 'video';
  return null;
}

export function validateMedia(file: Pick<PickedMedia, 'mime' | 'size'>): MediaProblem | null {
  const kind = mediaKind(file.mime);
  if (!kind) return 'unsupported_type';
  if (file.size <= 0) return 'empty_file';
  if (file.size > (kind === 'image' ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES)) return 'file_too_large';
  return null;
}

/** Whether another file may be added to the ones already chosen (up to four photos, or one video alone). */
export function canAddMedia(current: ReadonlyArray<Pick<PickedMedia, 'mime'>>, next: Pick<PickedMedia, 'mime'>): 'ok' | 'too_many_files' | 'mixed_media' {
  if (current.length === 0) return 'ok';
  const nextIsVideo = mediaKind(next.mime) === 'video';
  if (current.some((m) => mediaKind(m.mime) === 'video')) return nextIsVideo ? 'too_many_files' : 'mixed_media';
  if (nextIsVideo) return 'mixed_media';
  return current.length >= MAX_PHOTOS ? 'too_many_files' : 'ok';
}

export function validateDraft(input: {
  body: string;
  visibility: PostVisibility;
  communityId: string | null;
  media: ReadonlyArray<Pick<PickedMedia, 'mime'>>;
}): PostProblem | null {
  const text = input.body.trim();
  if (text.length > MAX_POST_CHARS) return 'too_long';
  if (text.length === 0 && input.media.length === 0) return 'empty_post';
  const videos = input.media.filter((m) => mediaKind(m.mime) === 'video').length;
  if (videos > 1 || (videos === 1 && input.media.length > 1)) return videos > 1 ? 'too_many_files' : 'mixed_media';
  if (input.media.length > MAX_PHOTOS) return 'too_many_files';
  if (input.visibility === 'community' && !input.communityId) return 'community_required';
  return null;
}

export function validateComment(body: string): 'empty' | 'too_long' | null {
  const text = body.trim();
  if (text.length === 0) return 'empty';
  return text.length > MAX_COMMENT_CHARS ? 'too_long' : null;
}

/** Extension for the storage path; the server only checks the mime type, the extension is cosmetic. */
export function extensionFor(name: string, mime: string): string {
  const fromMime: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
  };
  const known = fromMime[mime.toLowerCase()];
  if (known) return known;
  const base = name.split('?')[0] ?? '';
  const ext = base.includes('.') ? (base.split('.').pop()?.toLowerCase() ?? '') : '';
  return /^[a-z0-9]{1,5}$/.test(ext) ? ext : 'bin';
}

export type PickProblem = MediaProblem | 'too_many_files' | 'mixed_media';

/**
 * Adds freshly picked files to the ones already chosen, one by one. A file that is not allowed is left out and the first
 * reason is reported, so the screen can say why something is missing.
 */
export function acceptPicked(current: readonly PickedMedia[], incoming: readonly PickedMedia[]): { files: PickedMedia[]; problem: PickProblem | null } {
  const files = [...current];
  let problem: PickProblem | null = null;
  for (const file of incoming) {
    const bad = validateMedia(file);
    if (bad) {
      problem ??= bad;
      continue;
    }
    const fit = canAddMedia(files, file);
    if (fit !== 'ok') {
      problem ??= fit;
      continue;
    }
    files.push(file);
  }
  return { files, problem };
}
