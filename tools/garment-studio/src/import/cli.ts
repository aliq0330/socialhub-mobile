/**
 * Imports a garment package from the studio into the app:
 *
 *   npm run studio:import -- <package.garment.json> [--dry-run] [--replace]
 *
 * The package is the file the studio's "İndir" saves, or the asset its "Gönder" uploads (read with the artifact tools and saved to a
 * file). It is checked (`registry.ts`), its files are written to `assets/avatars/clothes/` and the garment is registered in the
 * app's lists, its two names and `assets/avatars/THIRD_PARTY.md`. Nothing is written when a check fails or the avatar folder would
 * pass its limit (52 MB, RULES M.3). `--replace` writes new files (and names) for a garment that is already registered.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AVATAR_FOLDER_LIMIT, checkFiles, isRegistered, parsePackage, REGISTRY_FILES, registryChanges, type RegistryFile } from './registry.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const dry = args.includes('--dry-run');
const replace = args.includes('--replace');
if (!file) {
  console.error('usage: npm run studio:import -- <package.garment.json> [--dry-run] [--replace]');
  process.exit(2);
}

function folderBytes(dir: string): number {
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) total += e.isDirectory() ? folderBytes(join(dir, e.name)) : statSync(join(dir, e.name)).size;
  return total;
}

try {
  const pkg = parsePackage(readFileSync(file, 'utf8'));
  const avatars = join(root, 'assets', 'avatars');
  const { triangles, hidden } = checkFiles(pkg, new Uint8Array(readFileSync(join(avatars, `${pkg.sex}.glb`))));
  const texts = Object.fromEntries(Object.entries(REGISTRY_FILES).map(([k, p]) => [k, readFileSync(join(root, p), 'utf8')])) as Record<RegistryFile, string>;
  const known = isRegistered(texts.types, pkg.id);
  if (known && !replace) throw new Error(`${pkg.id} is already registered: pass --replace to write its new files`);
  const out = {
    glb: join(avatars, 'clothes', `${pkg.id}.glb`),
    base: join(avatars, 'clothes', `${pkg.id}_base.jpg`),
    normal: join(avatars, 'clothes', `${pkg.id}_normal.jpg`),
  };
  const old = Object.values(out).reduce((s, f) => s + (existsSync(f) ? statSync(f).size : 0), 0);
  const added = pkg.glb.length + pkg.base.length + pkg.normal.length;
  const after = folderBytes(avatars) - old + added;
  const mb = (b: number) => `${(b / 1024 / 1024).toFixed(2)} MB`;
  console.log(`${pkg.id} (${pkg.sex}, ${pkg.slot}): ${triangles} triangles, GLB ${(pkg.glb.length / 1024).toFixed(0)} KB, pictures ${(pkg.base.length / 1024).toFixed(0)} + ${(pkg.normal.length / 1024).toFixed(0)} KB, hides ${hidden} body triangles`);
  console.log(`assets/avatars: ${mb(after)} after the import (limit ${mb(AVATAR_FOLDER_LIMIT)})`);
  if (after >= AVATAR_FOLDER_LIMIT) throw new Error(`the avatar folder would pass its ${mb(AVATAR_FOLDER_LIMIT)} limit (RULES M.3): the owner decides (a higher limit, smaller pictures, or another garment out)`);
  const changed = registryChanges(texts, pkg, triangles);
  if (dry) {
    console.log('dry run: nothing written');
    for (const k of Object.keys(changed) as RegistryFile[]) if (changed[k] !== texts[k]) console.log(`would change ${REGISTRY_FILES[k]}`);
  } else {
    writeFileSync(out.glb, pkg.glb);
    writeFileSync(out.base, pkg.base);
    writeFileSync(out.normal, pkg.normal);
    for (const k of Object.keys(changed) as RegistryFile[]) if (changed[k] !== texts[k]) writeFileSync(join(root, REGISTRY_FILES[k]), changed[k]);
    execFileSync(process.execPath, [join(root, 'tools/packs.mjs')], { stdio: 'inherit' }); // the app reads garments out of packs
    console.log(`written: assets/avatars/clothes/${pkg.id}{.glb,_base.jpg,_normal.jpg}; registry updated. Next: npx tsc --noEmit, npm test, renders for the owner (RULES M.5).`);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
