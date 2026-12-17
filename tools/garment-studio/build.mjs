// Builds the studio page into dist/: app.js and worker.js (esbuild bundles), index.html and the two bodies with their pictures and
// the shared clips (copied from assets/avatars, the same files the app ships). `node tools/garment-studio/build.mjs`
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const out = join(here, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const common = { bundle: true, format: 'esm', minify: true, target: ['es2020', 'safari15'], legalComments: 'none', logLevel: 'warning' };
await build({ ...common, entryPoints: [join(here, 'src/app/main.ts')], outfile: join(out, 'app.js') });
await build({ ...common, entryPoints: [join(here, 'src/app/worker.ts')], outfile: join(out, 'worker.js') });
copyFileSync(join(here, 'web/index.html'), join(out, 'index.html'));
const files = ['clips.glb'];
for (const sex of ['female', 'male']) files.push(`${sex}.glb`, `${sex}_base.jpg`, `${sex}_normal.jpg`, `${sex}_mr.jpg`);
for (const f of files) copyFileSync(join(root, 'assets/avatars', f), join(out, f));
let total = 0;
for (const f of ['index.html', 'app.js', 'worker.js', ...files]) total += statSync(join(out, f)).size;
console.log(`dist: ${(total / 1024 / 1024).toFixed(2)} MB (app.js ${(statSync(join(out, 'app.js')).size / 1024).toFixed(0)} KB, worker.js ${(statSync(join(out, 'worker.js')).size / 1024).toFixed(0)} KB)`);
