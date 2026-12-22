// Draws the round pictures of the demo accounts (assets/demo/NN.webp) from the avatars written in the demo migration, so a list picture and
// the 3D avatar are the same person. Run it after an avatar in the migration changes (needs Playwright with Chromium): node tools/demo/portraits.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { normalizeCreatorConfig } from '../../src/features/avatar/creator3d/engine/config.ts';
import { drawPictures } from '../avatars/pictures/draw.mjs';

const root = path.join(import.meta.dirname, '..', '..');
const sql = readFileSync(path.join(root, 'supabase', 'migrations', '20261226000000_demo_content.sql'), 'utf8');
/** Top and bottom of the picture, metres: hair to collar. */
const SPAN = { female: [1.73, 1.3], male: [1.85, 1.4] };

const jobs = [...sql.matchAll(/\(\s*(\d+), '[a-z0-9_]+',[^\n]*\n\s*'(\{"schemaVersion"[^']*\})'\)/g)].map(([, n, json]) => {
  const config = normalizeCreatorConfig(JSON.parse(json));
  const left = Number(n) % 2 === 0;
  return { name: n.padStart(2, '0'), config, clip: 'Idle_11', at: 0.05, turn: left ? -14 : 14, pitch: 0, width: 256, height: 256, span: SPAN[config.sex] };
});
if (jobs.length !== 16) throw new Error(`expected 16 demo avatars, found ${jobs.length}`);
process.exitCode = (await drawPictures(jobs, path.join(root, 'assets', 'demo'))) ? 1 : 0;
