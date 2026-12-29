/**
 * Deploys the file server, but only when its files changed, and waits until every file of this version answers: the app update that needs them goes out afterwards.
 *   node tools/files/deploy.mjs https://socialhub-files.aliq0330.workers.dev [--force]
 * Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, and `npm ci --prefix server/files`.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { collect } from './collect.mjs';
import { waitFor } from './wait.mjs';

const [address, force] = process.argv.slice(2);
if (!address) throw new Error('usage: deploy.mjs <address> [--force]');
const cwd = path.resolve(import.meta.dirname, '../../server/files');
const get = (p) => fetch(`${address}${p}`, { signal: AbortSignal.timeout(30_000) }).then((r) => (r.ok ? r : null), () => null);

const live = await get('/index.json').then((r) => r?.json()).catch(() => null);
const { build, files, old } = await collect(path.join(cwd, 'public'), {
  live,
  fetchOld: async (name) => {
    const r = await get(`/f/${name}`);
    return r && Buffer.from(await r.arrayBuffer());
  },
});
const running = await get('/health').then((r) => r?.text());
if (!force && running?.trim() === `ok ${build}`) console.log(`::notice::files: already serving build ${build}, not deployed again.`);
else {
  console.log(`${files.length} files, ${old.length} of earlier versions`);
  execFileSync('npx', ['wrangler', 'deploy'], { cwd, stdio: 'inherit' });
}
await waitFor(address, 5);
console.log(`::notice::files: build ${build} is there, all ${files.length} files answer.`);
