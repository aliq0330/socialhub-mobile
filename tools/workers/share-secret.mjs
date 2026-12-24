/**
 * Gives one of our Workers and the Supabase Edge Functions the same secret, once: when either side does not have it yet, a new random one is made
 * and set on both. It is never printed, never written to a file, and nobody has to know it. To change it, delete it on one side and deploy.
 *   node tools/workers/share-secret.mjs server/games OKEY_BANK_SECRET <supabase project ref>
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const [cwd, name, ref] = process.argv.slice(2);
if (!cwd || !/^[A-Z_]+$/.test(name ?? '') || !ref) throw new Error('usage: share-secret.mjs <folder> <NAME> <project ref>');
const API = `https://api.supabase.com/v1/projects/${ref}/secrets`;
const headers = { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' };
const call = async (init) => {
  const r = await fetch(API, { headers, signal: AbortSignal.timeout(20_000), ...init });
  if (!r.ok) throw new Error(`Supabase secrets: ${r.status}`);
  return r;
};

const there = (await (await call()).json()).some((s) => s.name === name);
const here = JSON.parse(execFileSync('npx', ['wrangler', 'secret', 'list', '--format', 'json'], { cwd, encoding: 'utf8' })).some((s) => s.name === name);
if (here && there) {
  console.log(`${name} is set on both sides.`);
} else {
  const value = randomBytes(32).toString('hex');
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${value}`);
  await call({ method: 'POST', body: JSON.stringify([{ name, value }]) });
  execFileSync('npx', ['wrangler', 'secret', 'put', name], { cwd, input: value, stdio: ['pipe', 'ignore', 'inherit'] });
  console.log(`${name} was made and set on both sides.`);
}
