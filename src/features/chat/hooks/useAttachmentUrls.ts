import { useEffect, useMemo, useState } from 'react';

import { SIGNED_URL_SECONDS } from '../services/supabase/supabaseAttachments';
import { chatServices } from '../services';
import type { Attachment } from '../types';

interface Cached {
  url: string;
  expiresAt: number;
}
const cache = new Map<string, Cached>();
const keyOf = (a: Pick<Attachment, 'bucket' | 'path'>) => `${a.bucket}/${a.path}`;

/**
 * Short-lived signed URLs for private files, cached until shortly before they expire. Files still being sent
 * (no bucket yet) are shown from their local URI instead. A file that cannot be signed has no entry.
 */
export function useAttachmentUrls(attachments: readonly Attachment[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const wanted = useMemo(() => attachments.filter((a) => a.bucket !== ''), [attachments]);
  const signature = wanted.map(keyOf).join('|');

  useEffect(() => {
    let live = true;
    const now = Date.now();
    const known: Record<string, string> = {};
    const missing: Attachment[] = [];
    for (const a of wanted) {
      const hit = cache.get(keyOf(a));
      if (hit && hit.expiresAt > now) known[keyOf(a)] = hit.url;
      else missing.push(a);
    }
    setUrls(known);
    if (missing.length === 0) return undefined;
    void chatServices.attachments.signedUrls(missing).then((fresh) => {
      if (!live) return;
      const expiresAt = Date.now() + (SIGNED_URL_SECONDS - 120) * 1000;
      for (const [k, url] of Object.entries(fresh)) cache.set(k, { url, expiresAt });
      setUrls((cur) => ({ ...cur, ...fresh }));
    });
    return () => {
      live = false;
    };
    // `signature` stands for the list of files.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return urls;
}

export const attachmentKey = keyOf;
