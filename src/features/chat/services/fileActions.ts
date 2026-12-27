import * as Clipboard from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import { Linking, Platform, Share } from 'react-native';

import { fileView, safeFileName } from '../domain/files';
import type { Attachment, ChatMessage } from '../types';

const FOLDER = 'chat-files';

/** Brings a file to the phone's own cache under its real name. Only the last one is kept there. */
async function fetchFile(url: string, file: Pick<Attachment, 'name'>): Promise<File> {
  const folder = new Directory(Paths.cache, FOLDER);
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  return File.downloadFileAsync(url, new File(folder, safeFileName(file.name)));
}

/** iPhone: the system's sheet (save, send, open in another app). Elsewhere the file opens in the phone's or the browser's own viewer. */
export async function shareFile(url: string, file: Pick<Attachment, 'name'>): Promise<void> {
  if (Platform.OS !== 'ios') return void (await Linking.openURL(url));
  const local = await fetchFile(url, file);
  await Share.share({ url: local.uri });
}

const photoOf = (message: ChatMessage) => (Platform.OS === 'web' ? undefined : message.attachments.find((a) => a.bucket !== '' && fileView(a.mime) === 'photo'));

/** What "copy" takes of a message: what is written in it, else its photo. A browser copies no photos. */
export const canCopy = (message: ChatMessage): boolean => !message.deletedAt && !message.sticker && Boolean(message.content || photoOf(message));

export async function copyMessage(message: ChatMessage, urlOf: (file: Attachment) => Promise<string | undefined>): Promise<boolean> {
  if (message.content) return Clipboard.setStringAsync(message.content);
  const photo = photoOf(message);
  const url = photo ? await urlOf(photo) : undefined;
  if (!photo || !url) return false;
  const local = await fetchFile(url, photo);
  await Clipboard.setImageAsync(await local.base64());
  return true;
}
