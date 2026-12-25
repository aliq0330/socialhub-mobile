import type { SupabaseClient } from '@supabase/supabase-js';

import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import { KEEP_HEADER } from '../../../../shared/media/photoRules.ts';
import { sendFile } from '../../../../shared/media/upload.ts';
import { chatError } from '../../errors.ts';
import { messageTypeForMime, storageExtension, validateFile } from '../../domain/validation.ts';
import type { PickedFile } from '../../types/index.ts';
import type { AttachmentService, UploadedAttachment } from '../chatService.ts';

export type AttachmentClient = Pick<SupabaseClient, 'auth' | 'storage'>;

export interface UploadRequest {
  url: string;
  headers: Record<string, string>;
  file: { uri: string; mimeType: string };
  onProgress?: (fraction: number) => void;
}
export type UploadTransport = (request: UploadRequest) => Promise<{ status: number; body: string }>;

export interface AttachmentDeps {
  client: AttachmentClient;
  supabaseUrl: string;
  anonKey: string;
  transport: UploadTransport;
  randomId: () => string;
  /** Makes the small copy of a photo for the bubbles and lists; null when it needs none. */
  smallCopy?: (photo: PickedFile) => Promise<{ uri: string; mimeType: string } | null>;
}

const BUCKET_FOR = { image: 'chat-images', video: 'chat-videos', audio: 'chat-audio', file: 'chat-files' } as const;
export const SIGNED_URL_SECONDS = 60 * 60;

/**
 * Files live in private buckets. The upload goes to `<conversation id>/<my user id>/<uuid>.<ext>`; the Storage
 * policies check membership and that folder, and `send_message` re-checks path, type, size and that the object
 * exists. Viewing uses short-lived signed URLs, which Storage only issues to people who may read the object.
 */
export class SupabaseAttachmentService implements AttachmentService {
  readonly source = 'supabase' as const;
  private readonly deps: AttachmentDeps;

  constructor(deps: AttachmentDeps) {
    this.deps = deps;
  }

  async upload({ conversationId, userId, file, onProgress }: Parameters<AttachmentService['upload']>[0]): Promise<ServiceResult<UploadedAttachment>> {
    const type = messageTypeForMime(file.mime);
    if (!type) return fail('unsupported_type', chatError('unsupported_type').message);
    const problem = validateFile(type, file);
    if (problem) return fail(problem, chatError(problem).message);

    const token = (await this.deps.client.auth.getSession()).data.session?.access_token;
    if (!token) return fail('not_signed_in', chatError('not_signed_in').message);

    const bucket = BUCKET_FOR[type];
    const base = this.deps.supabaseUrl.replace(/\/+$/, '');
    let path: string;
    try {
      const { path: sent, answer: response } = await sendFile({
        name: `${conversationId}/${userId}/${this.deps.randomId()}`,
        extension: storageExtension(file.name, file.mime),
        file: { uri: file.uri, mimeType: file.mime },
        small: type === 'image' ? ((await this.deps.smallCopy?.(file)) ?? null) : null,
        send: (to, what, isFile) =>
          this.deps.transport({
            url: `${base}/storage/v1/object/${bucket}/${to}`,
            headers: { apikey: this.deps.anonKey, Authorization: `Bearer ${token}`, 'x-upsert': 'false', ...KEEP_HEADER },
            file: what,
            onProgress: isFile ? onProgress : undefined,
          }),
        drop: (lost) => this.deps.client.storage.from(bucket).remove([lost]),
      });
      path = sent;
      if (response.status === 0) return fail('network', chatError('upload_failed').message);
      if (response.status === 401 || response.status === 403) return fail('forbidden', chatError('forbidden').message);
      if (response.status === 413) return fail('file_too_large', chatError('file_too_large').message);
      if (response.status < 200 || response.status >= 300) return fail('upload_failed', chatError('upload_failed').message);
    } catch {
      return fail('network', chatError('upload_failed').message);
    }
    return ok({ bucket, path, name: file.name, mime: file.mime, size: file.size, width: file.width, height: file.height, durationMs: file.durationMs });
  }

  async signedUrls(items: ReadonlyArray<{ bucket: string; path: string }>): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    const byBucket = new Map<string, string[]>();
    for (const item of items) byBucket.set(item.bucket, [...(byBucket.get(item.bucket) ?? []), item.path]);
    for (const [bucket, paths] of byBucket) {
      try {
        const { data } = await this.deps.client.storage.from(bucket).createSignedUrls(paths, SIGNED_URL_SECONDS);
        for (const row of data ?? []) if (row.path && row.signedUrl) out[`${bucket}/${row.path}`] = row.signedUrl;
      } catch {
        // A file that cannot be signed simply shows no preview.
      }
    }
    return out;
  }
}
