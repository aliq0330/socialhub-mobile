/**
 * The pictures of the venues in the app's lists (assets/canli/*.webp), taken from the real 3D venues.
 *   node tools/venues/covers.mjs <empty working dir> [venue ...]
 * Run it after a venue's look has changed. Python with Pillow (VENUE_PYTHON) writes the WebP files.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
/** file: venue, eye x,y,z, looked-at x,y,z (engine metres). */
const WIDE = {
  wedding: ['wedding-registry-office', '-6.5,2.7,-7.5,1.5,1.2,3'],
  courtroom: ['courtroom', '-5,3,-7,1,1.4,5'],
  concert: ['concert-arena', '0,4,-12,0,3.2,8'],
  cinema: ['cinema-hall', '3,4.2,-7,0,2.4,8'],
  club: ['nightclub', '-4,2.6,-8,1,1.6,5'],
  cafe: ['cafe', '-4.5,2.5,-5,2,1,3'],
  restaurant: ['restaurant', '-3,2.5,-6.6,4,1,4'],
  park: ['park', '0,3.4,-13,0,1.4,2'],
  stadium: ['stadium', '-24,9,-13,6,0,3'],
  arcade: ['game-arcade', '-8,2.8,-8,3,1,3'],
  mall: ['shopping-mall', '0,4.2,-14,0,2.6,2'],
  beach: ['beach', '-9,2.6,-7,1,1.3,9'],
  hotel: ['hotel-lobby', '-6,3,-7,3,1.3,5'],
  home: ['home', '-1.5,2.3,-5,0,1.1,3.5'],
  festival: ['festival', '4.5,2.6,-5,-1,3.4,9'],
};
const TALL = {
  f_cafe: ['cafe', '-4.6,1.9,-5.4,0.6,1.5,3'],
  f_arcade: ['game-arcade', '-2,2.2,-8.6,-1,1.9,3'],
  f_cinema: ['cinema-hall', '0,2.9,-4.5,0,2.9,8'],
  f_wedding: ['wedding-registry-office', '0,2.1,-9,0,2.2,6'],
  f_beach: ['beach', '3,2.2,-4,4,2.4,12'],
  f_park: ['park', '0,3,-13,0,2.2,2'],
  f_club: ['nightclub', '0,2.4,-7,0,2.6,6'],
  f_concert: ['concert-arena', '0,3,-9,0,4.2,8'],
};

const [dir, ...only] = process.argv.slice(2);
if (!dir) throw new Error('usage: node tools/venues/covers.mjs <empty working dir> [venue ...]');
for (const [views, w, h, fov] of [[WIDE, 900, 700, 55], [TALL, 780, 1688, 62]]) {
  for (const [file, [venue, view]] of Object.entries(views)) {
    if (only.length && !only.includes(venue)) continue;
    const out = path.resolve(dir, file);
    execFileSync('node', [path.join(ROOT, 'tools/venues/preview/run.cjs'), 'venue', venue, out, `${w}`, `${h}`, `${fov}`, '1', 'high', `c:${view}`], { cwd: ROOT, stdio: 'ignore' });
    execFileSync(process.env.VENUE_PYTHON ?? 'python3', ['-I', '-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=80,method=6)', path.join(out, 'c.jpg'), path.join(ROOT, 'assets/canli', `${file}.webp`)]);
    console.log(file);
  }
}
