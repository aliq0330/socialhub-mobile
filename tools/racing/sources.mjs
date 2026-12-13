// The files the SocialHub Racing verifier bundle is built from (and whose hash it carries). Shared by the build script and the test.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

const ENGINE = 'src/features/games/games/racing/engine/';

/** Every engine file (the replay may touch any of them), sorted, without tests. */
export function sources(root) {
  return readdirSync(root + ENGINE)
    .filter((f) => f.endsWith('.ts'))
    .sort()
    .map((f) => ENGINE + f);
}

/** sha256 over the sources (line endings normalised, so a checkout on Windows gives the same hash). */
export function sourceHash(root) {
  const h = createHash('sha256');
  for (const f of sources(root)) h.update(f + '\n' + readFileSync(root + f, 'utf8').replace(/\r\n/g, '\n') + '\n');
  return h.digest('hex');
}
