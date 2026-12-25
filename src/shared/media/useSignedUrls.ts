import { useEffect, useMemo, useState } from 'react';

import { fileKey, type FileRef, type SignedUrls } from './signedUrls.ts';

/** The addresses of these files as far as they are known, by `fileKey`. A file that cannot be signed has no entry. */
export function useSignedUrls(store: SignedUrls, files: readonly FileRef[]): Record<string, string> {
  const signature = files.map(fileKey).join('|');
  // `signature` stands for the list of files.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const wanted = useMemo(() => files, [signature]);
  const [urls, setUrls] = useState<Record<string, string>>(() => store.get(wanted));
  useEffect(() => {
    let live = true;
    setUrls(store.get(wanted));
    if (wanted.length > 0) void store.load(wanted).then((all) => { if (live) setUrls(all); });
    return () => {
      live = false;
    };
  }, [store, wanted]);
  return urls;
}
