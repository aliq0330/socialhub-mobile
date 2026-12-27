import { SignedUrls, fileKey, ofAccount, smallPathOf, useSignedUrls } from '@/shared/media';

import { SIGNED_URL_SECONDS } from '../services/supabase/supabaseAttachments';
import { chatServices } from '../services';
import type { Attachment } from '../types';

type FileOf = Pick<Attachment, 'bucket' | 'path'>;

const urls = ofAccount(new SignedUrls({ sign: (files) => chatServices.attachments.signedUrls(files), lifetime: (SIGNED_URL_SECONDS - 120) * 1000 }));

/** The address of one file itself, not of its small copy. */
export const attachmentUrl = async (file: FileOf): Promise<string | undefined> => (await urls.load([{ bucket: file.bucket, path: file.path }]))[fileKey(file)];

export const attachmentKey = (a: FileOf): string => fileKey(a);

/**
 * Short-lived signed URLs for private files, by `attachmentKey`. Files still being sent (no bucket yet) are shown from their local URI
 * instead. A file that cannot be signed has no entry. `small`: the copy for bubbles and lists (the photo itself when it has none).
 */
export function useAttachmentUrls(attachments: readonly FileOf[], small = false): Record<string, string> {
  const wanted = attachments.filter((a) => a.bucket !== '');
  const at = (a: FileOf) => ({ bucket: a.bucket, path: small ? smallPathOf(a.path) : a.path });
  const found = useSignedUrls(urls, wanted.map(at));
  if (!small) return found;
  return Object.fromEntries(wanted.flatMap((a) => { const url = found[fileKey(at(a))]; return url ? [[fileKey(a), url]] : []; }));
}
