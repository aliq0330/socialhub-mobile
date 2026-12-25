import { largeExtension, smallPathOf } from './photoRules.ts';

export interface LocalFile {
  uri: string;
  mimeType: string;
}
export interface UploadAnswer {
  status: number;
  body: string;
}

/**
 * Sends a file and, for a photo that has one, its small copy. The copy goes first, because the photo's name says that it is there; when it
 * does not arrive the photo gets a plain name, and when the photo does not arrive the copy is taken away again (`drop`).
 * Throws what `send` throws for the file itself.
 */
export async function sendFile(job: {
  /** Path without an extension. */
  name: string;
  extension: string;
  file: LocalFile;
  small: LocalFile | null;
  send(path: string, file: LocalFile, isFile: boolean): Promise<UploadAnswer>;
  drop(path: string): Promise<unknown>;
}): Promise<{ path: string; answer: UploadAnswer }> {
  const arrived = (a: UploadAnswer | null) => a !== null && a.status >= 200 && a.status < 300;
  const plain = `${job.name}.${job.extension}`;
  const large = `${job.name}.${largeExtension(job.extension)}`;
  const paired = job.small !== null && arrived(await job.send(smallPathOf(large), job.small, false).catch(() => null));
  const path = paired ? large : plain;
  let answer: UploadAnswer | null = null;
  try {
    answer = await job.send(path, job.file, true);
    return { path, answer };
  } finally {
    if (paired && !arrived(answer)) void job.drop(smallPathOf(large)).catch(() => undefined);
  }
}
