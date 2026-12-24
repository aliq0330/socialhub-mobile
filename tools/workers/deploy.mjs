/**
 * Deploys one of our Cloudflare Workers, but only when its code changed: a deploy ends every open connection, and most merges do not touch it.
 * The Worker says at /health which build it runs (`ok <fingerprint>`); the same fingerprint means there is nothing to do.
 *   node tools/workers/deploy.mjs server/rooms https://socialhub-rooms.aliq0330.workers.dev [--force]
 * Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, and `npm ci` in that folder.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [dir, address, force] = process.argv.slice(2);
if (!dir || !address) throw new Error('usage: deploy.mjs <folder> <address> [--force]');
const cwd = path.resolve(dir);
const wrangler = (args, stdio) => execFileSync('npx', ['wrangler', ...args], { cwd, stdio });

const out = mkdtempSync(path.join(tmpdir(), 'worker-'));
wrangler(['deploy', '--dry-run', '--outdir', out], 'ignore');
const hash = createHash('sha256').update(readFileSync(path.join(cwd, 'wrangler.jsonc')));
// The bundle itself; the source map and the readme beside it hold paths and dates.
for (const f of readdirSync(out).filter((n) => !/\.map$|^README/.test(n)).sort()) hash.update(f).update(readFileSync(path.join(out, f), 'utf8').replace(/^\/\/.*$/gm, ''));
rmSync(out, { recursive: true });
const build = hash.digest('hex').slice(0, 16);

const running = async () => (await fetch(`${address}/health`, { signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.text() : ''), () => '')).trim();
if (!force && (await running()) === `ok ${build}`) {
  console.log(`::notice::${dir}: already running build ${build}, not deployed again.`);
  process.exit(0);
}
wrangler(['deploy', '--var', `BUILD:${build}`], 'inherit');
let now = '';
for (let i = 0; i < 15 && now !== `ok ${build}`; i += 1) {
  if (i) await new Promise((done) => setTimeout(done, 2000));
  now = await running();
}
if (now !== `ok ${build}`) {
  console.error(`::error::${address}/health answers "${now}", expected "ok ${build}".`);
  process.exit(1);
}
console.log(`::notice::${dir}: build ${build} is deployed and answers.`);
