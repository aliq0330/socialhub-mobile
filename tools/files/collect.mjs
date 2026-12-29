/**
 * Puts the files of the file server together in server/files/public/ (docs/ONLINE-FILES.md):
 *   f/<hash>.<type>   every file of src/core/online/files.ts, checked against its hash
 *   index.json        what is there: `now` (files of this version) and `old` (files of earlier versions, with the day they went out of use)
 *   health            `ok <fingerprint of the files>`
 *   _headers          any page may read them; they may be kept for ever, because an address never changes its content
 * A phone still running the version from before an update asks for the old files: they stay for KEEP_DAYS, copied over from the running server (`live`).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
export const KEEP_DAYS = 45;
const NAME = /^[0-9a-f]{20}\.(glb|jpg|png)$/;
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** The files that are in use no longer but stay: what the running server has and this version does not, until they are too old. Pure. */
export function oldFiles(now, live, today) {
  const old = {};
  const add = (name, day) => {
    if (NAME.test(name) && !now.has(name) && Date.parse(today) - Date.parse(day) <= KEEP_DAYS * 86_400_000) old[name] = day;
  };
  for (const [name, day] of Object.entries(live?.old ?? {})) add(name, day);
  for (const name of live?.now ?? []) add(name, today);
  return old;
}

export async function collect(out, { live = null, fetchOld = async () => null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const { ONLINE_FILES } = await import('../../src/core/online/files.ts');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(path.join(out, 'f'), { recursive: true });
  const now = new Set();
  for (const [name, [hash, bytes]] of Object.entries(ONLINE_FILES)) {
    const b = readFileSync(path.join(ROOT, 'assets/avatars', name));
    if (b.length !== bytes || !sha(b).startsWith(hash)) throw new Error(`${name} changed: run node tools/packs.mjs`);
    const file = `${hash}${path.extname(name)}`;
    now.add(file);
    writeFileSync(path.join(out, 'f', file), b);
  }
  const old = oldFiles(now, live, today);
  for (const name of Object.keys(old)) {
    const b = await fetchOld(name);
    if (b && sha(b).startsWith(name.slice(0, 20))) writeFileSync(path.join(out, 'f', name), b);
    else delete old[name]; // it is gone, or not what it says it is
  }
  const list = [...now].sort();
  const build = sha(list.join('\n')).slice(0, 16);
  writeFileSync(path.join(out, 'index.json'), JSON.stringify({ now: list, old }));
  writeFileSync(path.join(out, 'health'), `ok ${build}`);
  writeFileSync(
    path.join(out, '_headers'),
    '/*\n  Access-Control-Allow-Origin: *\n  X-Content-Type-Options: nosniff\n/f/*\n  Cache-Control: public, max-age=31536000, immutable\n/health\n  Cache-Control: no-store\n/index.json\n  Cache-Control: no-store\n',
  );
  return { build, files: list, old: Object.keys(old) };
}
