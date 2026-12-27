import type { MessageType, PickedFile } from '../types/index.ts';

export const MAX_TEXT_LENGTH = 4000;
export const MAX_GROUP_TITLE = 80;
/** A new group's size limit (the database default of `conversations.max_members`). */
export const MAX_GROUP_MEMBERS = 50;
export const MAX_DESCRIPTION = 300;

/** Defaults of `chat_limits` (max_bytes_*). Video is 50 MB because of the free Storage plan. */
export const SIZE_LIMITS: Record<'image' | 'video' | 'audio' | 'file', number> = {
  image: 15 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  audio: 25 * 1024 * 1024,
  file: 25 * 1024 * 1024,
};

/** Same lists as `_mime_ok` in the database (20270213000000_chat_file_kinds.sql). */
export const ALLOWED_MIME: Record<'image' | 'video' | 'audio' | 'file', readonly string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4', 'video/quicktime'],
  audio: ['audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/x-m4a', 'audio/m4a', 'audio/wav'],
  file: [
    'application/pdf',
    'text/plain',
    'application/zip',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/csv',
    'application/rtf',
  ],
};

const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mov: 'video/quicktime',
  m4a: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', pdf: 'application/pdf', txt: 'text/plain', zip: 'application/zip',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv', rtf: 'application/rtf',
};
export const mimeFromName = (name: string): string | null => EXT_MIME[name.split('?')[0]?.split('.').pop()?.toLowerCase() ?? ''] ?? null;

/** Other names phones and browsers have for a kind we know. */
const SAME_AS: Record<string, string> = {
  'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/vnd.wave': 'audio/wav', 'audio/mp3': 'audio/mpeg',
  'application/x-zip-compressed': 'application/zip', 'application/x-zip': 'application/zip',
  'text/rtf': 'application/rtf', 'application/x-rtf': 'application/rtf', 'text/comma-separated-values': 'text/csv', 'application/csv': 'text/csv',
};

/** The kind a picked file is sent as: what the phone says, in our own words; its name decides when the phone does not know. */
export function kindOfPicked(mime: string | null | undefined, name: string): string {
  const said = (mime ?? '').split(';')[0]!.trim().toLowerCase();
  const known = SAME_AS[said] ?? said;
  return messageTypeForMime(known) ? known : (mimeFromName(name) ?? (known || 'application/octet-stream'));
}

export type FileProblem = 'unsupported_type' | 'file_too_large' | 'empty_file';
export type MessageProblem = 'empty' | 'too_long' | 'no_file' | 'too_many_files';

export function validateFile(type: MessageType, file: Pick<PickedFile, 'mime' | 'size'>): FileProblem | null {
  if (type === 'text' || type === 'system' || type === 'game_invite') return 'unsupported_type';
  if (file.size <= 0) return 'empty_file';
  if (!ALLOWED_MIME[type].includes(file.mime.toLowerCase())) return 'unsupported_type';
  if (file.size > SIZE_LIMITS[type]) return 'file_too_large';
  return null;
}

/** Message type a picked file should be sent as, or `null` when the type is not allowed at all. */
export function messageTypeForMime(mime: string): Exclude<MessageType, 'text' | 'system' | 'game_invite'> | null {
  const lower = mime.toLowerCase();
  for (const type of ['image', 'video', 'audio', 'file'] as const) {
    if (ALLOWED_MIME[type].includes(lower)) return type;
  }
  return null;
}

export function validateOutgoing(type: MessageType, content: string | null | undefined, files: readonly PickedFile[] = []): MessageProblem | null {
  const text = (content ?? '').trim();
  if (text.length > MAX_TEXT_LENGTH) return 'too_long';
  if (type === 'text') return text.length === 0 ? 'empty' : null;
  if (files.length === 0) return 'no_file';
  if (files.length > 1) return 'too_many_files';
  return null;
}

/** Safe storage file name: keeps the extension, drops everything else. */
export function storageExtension(name: string, mime: string): string {
  const map: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'application/pdf': 'pdf' };
  // The kind of a photo decides: its name may say something older (a HEIC written again as JPEG).
  const known = map[mime.toLowerCase()];
  if (known && mime.toLowerCase().startsWith('image/')) return known;
  return /\.([A-Za-z0-9]{1,5})$/.exec(name)?.[1]?.toLowerCase() ?? known ?? 'bin';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string): boolean => UUID.test(value);
