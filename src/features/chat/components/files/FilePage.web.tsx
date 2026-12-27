import { useState } from 'react';

import type { Attachment } from '../../types';
import { FileFace } from './FileFace';

/** In the browser: a PDF in the browser's own reader; other documents are opened outside. */
export function FilePage({ url, file, onShare }: { url: string; file: Attachment; onShare(): void }) {
  const [address] = useState(url);
  if (file.mime !== 'application/pdf') return <FileFace file={file} onShare={onShare} />;
  return <iframe title={file.name} src={address} style={{ flex: 1, width: '100%', border: 0 }} />;
}
