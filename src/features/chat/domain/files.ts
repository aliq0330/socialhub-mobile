import type { Attachment, ChatMessage } from '../types/index.ts';

/**
 * How a file of a chat is shown over the whole screen (docs/CHAT-ARCHITECTURE.md, "Files"): `page` is a document the phone can draw itself
 * (PDF, Word, Excel, PowerPoint, RTF), `text` is read and written out by the app, `other` has a name and a size only (a ZIP).
 */
export type FileView = 'photo' | 'video' | 'audio' | 'page' | 'text' | 'other';

export function fileView(mime: string): FileView {
  const m = mime.toLowerCase();
  if (m.startsWith('image/')) return 'photo';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'text/plain' || m === 'text/csv') return 'text';
  if (m === 'application/zip') return 'other';
  return m === 'application/pdf' || m === 'application/msword' || m === 'application/rtf' || m.startsWith('application/vnd.') ? 'page' : 'other';
}

/** The file of a sent message that opens over the screen when the message is tapped; a voice message plays where it stands. */
export function openable(message: Pick<ChatMessage, 'deletedAt' | 'attachments' | 'seq'>): Attachment | undefined {
  if (message.deletedAt || message.seq === null) return undefined;
  return message.attachments.find((a) => a.bucket !== '' && fileView(a.mime) !== 'audio');
}

/** Spoken into the app (its length is known and it has the recorder's name), not a sound file somebody picked. */
export const isVoice = (file: Pick<Attachment, 'mime' | 'name' | 'durationMs'>): boolean => file.mime.startsWith('audio/') && (file.durationMs !== null || /^voice-\d+\./.test(file.name));

/** Size in the largest unit that keeps it above one: [value, unit]. */
export function fileSize(bytes: number): { value: number; unit: 'KB' | 'MB' } {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb < 1024 ? { value: kb, unit: 'KB' } : { value: Math.round((bytes / (1024 * 1024)) * 10) / 10, unit: 'MB' };
}

/** 0:07, 12:30, 1:02:03 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

export const RATES = [1, 1.5, 2] as const;
export const nextRate = (rate: number): number => RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length]!;

/** A name that is safe as a file name on the phone; it keeps its ending. */
export function safeFileName(name: string): string {
  const clean = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim();
  if (clean.length <= 100) return clean || 'file';
  const end = /\.[A-Za-z0-9]{1,5}$/.exec(clean)?.[0] ?? '';
  return clean.slice(0, 100 - end.length) + end;
}
