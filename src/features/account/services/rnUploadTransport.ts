import type { UploadRequest, UploadTransport } from './supabase/supabaseStorageService.ts';

/**
 * React Native upload using XMLHttpRequest, because `fetch` cannot report upload progress.
 * The local file is read as a Blob and sent as the raw request body with its own content type,
 * which the Storage API accepts.
 */
export const xhrUploadTransport: UploadTransport = async ({ url, headers, file, onProgress }: UploadRequest) => {
  const blob = await (await fetch(file.uri)).blob();
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.setRequestHeader('Content-Type', file.mimeType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(Math.min(1, event.loaded / event.total));
    };
    xhr.onload = () => resolve({ status: xhr.status, body: typeof xhr.responseText === 'string' ? xhr.responseText : '' });
    // status 0 is reported as a network failure by the caller.
    xhr.onerror = () => resolve({ status: 0, body: '' });
    xhr.ontimeout = () => resolve({ status: 0, body: '' });
    xhr.timeout = 60_000;
    xhr.send(blob);
  });
};
