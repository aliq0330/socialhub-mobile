import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { preparePhoto } from '@/shared/media';

import { messageTypeForMime, validateFile } from '../domain/validation';
import { chatError } from '../errors';
import type { PickedFile } from '../types';

export interface PickedMedia {
  file: PickedFile;
  type: 'image' | 'video' | 'audio' | 'file';
}
export type PickResult = ({ ok: true } & PickedMedia) | { ok: false; message: string };

const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime',
  m4a: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', pdf: 'application/pdf', txt: 'text/plain', zip: 'application/zip',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
export const mimeFromName = (name: string): string | null => EXT_MIME[name.split('?')[0]?.split('.').pop()?.toLowerCase() ?? ''] ?? null;

/** Size on disk, without reading the file (a long video would not fit in memory). 0 when it is not known. */
function sizeOnDisk(uri: string): number {
  if (Platform.OS === 'web' || !uri.startsWith('file:')) return 0;
  try {
    return new File(uri).size ?? 0;
  } catch {
    return 0;
  }
}

/** Real size of a local file, for pickers that do not report one. 0 when it cannot be read. */
export async function sizeOfUri(uri: string): Promise<number> {
  const known = sizeOnDisk(uri);
  if (known > 0) return known;
  try {
    return (await (await fetch(uri)).blob()).size;
  } catch {
    return 0;
  }
}

/** Fills in a missing size, makes a photo light enough to send, then checks the file against the same type and size rules the server enforces. */
export async function acceptFile(picked: PickedFile): Promise<PickResult> {
  const known = picked.size > 0 ? picked : { ...picked, size: await sizeOfUri(picked.uri) };
  const file = known.mime.startsWith('image/') ? await preparePhoto(known) : known;
  const type = messageTypeForMime(file.mime);
  if (!type) return { ok: false, message: chatError('unsupported_type').message };
  const problem = validateFile(type, file);
  if (problem) return { ok: false, message: chatError(problem).message };
  return { ok: true, file, type };
}
