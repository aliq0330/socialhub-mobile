/**
 * Connects the database to the room relay (docs/ROOMS-SERVER.md, "Canlı haberler"): one new random secret is written into `live_link` and
 * set on the Worker, then the database itself sends a test request and the relay must answer 200. Only then the link is switched on.
 * If anything fails, the Worker loses the secret again, so the app keeps listening on Supabase Realtime. Already connected and working:
 * nothing changes. The secret is never printed.
 *   node tools/workers/link-live.mjs server/rooms https://socialhub-rooms.aliq0330.workers.dev <supabase project ref>
 * Needs SUPABASE_ACCESS_TOKEN, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

const NAME = 'LIVE_PUSH_SECRET';
const [cwd, address, ref] = process.argv.slice(2);
if (!cwd || !/^https?:\/\/[A-Za-z0-9.:-]+$/.test(address ?? '') || !ref) throw new Error('usage: link-live.mjs <folder> <address> <project ref>');
const API = `${process.env.SUPABASE_API_URL ?? 'https://api.supabase.com'}/v1/projects/${ref}/database/query`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function sql(query) {
  const r = await fetch(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(30_000),
  });
  // Never the answer's text: it may repeat the query, and with it the secret.
  if (!r.ok) throw new Error(`Supabase database query: ${r.status}`);
  return r.json();
}
const wrangler = (args, input) => execFileSync('npx', ['wrangler', ...args], { cwd, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] });

/** The database posts an empty list with its own secret; its answer is what the real hints would get. */
async function answers(tries) {
  let status = 'no answer';
  for (let i = 0; i < tries; i += 1) {
    const [{ id }] = await sql('select public._live_test() as id');
    for (let k = 0; k < 8; k += 1) {
      await sleep(1000);
      const [row] = await sql(`select status_code, timed_out from net._http_response where id = ${Number(id)}`);
      if (!row) continue;
      status = String(row.status_code ?? (row.timed_out ? 'timed out' : 'failed'));
      if (status === '200') return true;
      break;
    }
  }
  console.log(`The relay answered the database: ${status}`);
  return false;
}

const url = `${address}/push`;
const [link] = await sql('select url, enabled from public.live_link');
const known = JSON.parse(wrangler(['secret', 'list', '--format', 'json'])).some((s) => s.name === NAME);
if (known && link?.enabled && link.url === url && (await answers(3))) {
  console.log('::notice::The database and the relay are connected.');
  process.exit(0);
}

try {
  const secret = randomBytes(32).toString('hex');
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${secret}`);
  await sql(
    `insert into public.live_link (url, secret, enabled) values ('${url}', '${secret}', false) on conflict (id) do update set url = excluded.url, secret = excluded.secret, enabled = false, updated_at = now()`,
  );
  wrangler(['secret', 'put', NAME], secret);
  // A new secret needs a moment until every place of Cloudflare has it.
  if (!(await answers(6))) throw new Error('the test request did not arrive');
  await sql('update public.live_link set enabled = true, updated_at = now()');
  console.log('::notice::The database and the relay are connected now.');
} catch (e) {
  await sql('update public.live_link set enabled = false').catch(() => undefined);
  try {
    wrangler(['secret', 'delete', NAME], 'y\n');
  } catch {
    // it was never set
  }
  throw e;
}
