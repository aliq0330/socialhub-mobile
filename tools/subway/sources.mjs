// The files the Subway verifier bundle is built from (and whose hash it carries). Shared by the build script and the test.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const SOURCES = [
  'src/features/games/games/subway/engine/course.ts',
  'src/features/games/games/subway/engine/sim.ts',
  'src/features/games/games/subway/engine/tape.ts',
  'src/features/games/games/subway/engine/race.ts',
  'tools/subway/three-math.mjs',
  'node_modules/three/package.json',
];

/** sha256 over the sources (line endings normalised, so a checkout on Windows gives the same hash). */
export function sourceHash(root) {
  const h = createHash('sha256');
  for (const f of SOURCES) h.update(f + '\n' + readFileSync(root + f, 'utf8').replace(/\r\n/g, '\n') + '\n');
  return h.digest('hex');
}
