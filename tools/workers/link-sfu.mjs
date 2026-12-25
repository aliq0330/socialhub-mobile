/**
 * Connects the voice server with Cloudflare Realtime (docs/VOICE.md §7), once: makes the SFU app and the TURN key in our account and gives their secrets
 * to the Worker. They are never printed and never written to a file; to change them, delete them on the Worker and deploy.
 *   node tools/workers/link-sfu.mjs server/voice https://socialhub-voice.aliq0330.workers.dev
 * Needs CLOUDFLARE_API_TOKEN (with Account > Realtime > Edit) and CLOUDFLARE_ACCOUNT_ID. Without that permission it says so and changes nothing: the
 * voice server then answers "not ready" and the app shows no microphone.
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const NAME = 'socialhub-voice';

/** `http` and `put` come in from outside, so the test plays it without an account. */
export async function linkSfu({ have, account, token, put, http = fetch, mask = () => undefined, log = console.log }) {
  const missing = ['SFU_APP', 'SFU_SECRET', 'TURN_KEY', 'TURN_SECRET'].filter((n) => !have.includes(n));
  if (missing.length === 0) return 'there';
  const make = async (paths) => {
    let why = '';
    for (const p of paths) {
      const r = await http(`https://api.cloudflare.com/client/v4/accounts/${account}/${p}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: NAME }), signal: AbortSignal.timeout(20_000) });
      const v = await r.json().catch(() => ({}));
      const [id, secret] = [v.result?.uid, v.result?.secret ?? v.result?.key];
      if (r.ok && id && secret) { mask(secret); return { id, secret }; }
      why = `${p}: ${r.status} ${(v.errors ?? []).map((e) => `${e.code} ${e.message}`).join(', ')}`;
      // Only an unknown address is tried under its other name.
      if (r.status !== 404) break;
    }
    throw new Error(why);
  };
  const secrets = {};
  // Both at once or not at all: an app without its secret on the Worker would be of no use, and the secret is told only once.
  if (missing.includes('SFU_APP') || missing.includes('SFU_SECRET')) {
    const app = await make(['realtime/sfu_apps', 'calls/apps']);
    const r = await http(`https://rtc.live.cloudflare.com/v1/apps/${app.id}/sessions/new`, { method: 'POST', headers: { Authorization: `Bearer ${app.secret}` }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) log(`::warning::the new SFU app answers ${r.status}`);
    Object.assign(secrets, { SFU_APP: app.id, SFU_SECRET: app.secret });
  }
  if (missing.includes('TURN_KEY') || missing.includes('TURN_SECRET')) {
    // Networks that let only web traffic through need it; everybody else talks without.
    const key = await make(['realtime/turn_keys', 'calls/turn_keys']).catch((e) => { log(`::warning::no TURN key (${e.message}): voice works, except in networks that block it.`); return null; });
    if (key) Object.assign(secrets, { TURN_KEY: key.id, TURN_SECRET: key.secret });
  }
  if (Object.keys(secrets).length > 0) await put(secrets);
  return `made ${Object.keys(secrets).filter((n) => !n.endsWith('SECRET')).join(', ')}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [cwd, address] = process.argv.slice(2);
  if (!cwd || !address) throw new Error('usage: link-sfu.mjs <folder> <address>');
  const have = JSON.parse(execFileSync('npx', ['wrangler', 'secret', 'list', '--format', 'json'], { cwd, encoding: 'utf8' })).map((s) => s.name);
  const done = await linkSfu({
    have, account: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_API_TOKEN,
    mask: (v) => { if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${v}`); },
    put: async (secrets) => { execFileSync('npx', ['wrangler', 'secret', 'bulk'], { cwd, input: JSON.stringify(secrets), stdio: ['pipe', 'ignore', 'inherit'] }); },
  });
  let status = null;
  for (let i = 0; i < 10 && !status?.ready; i += 1) {
    if (i) await new Promise((r) => setTimeout(r, 2000));
    status = await fetch(`${address}/status`).then((r) => r.json(), () => null);
  }
  if (!status?.ready) throw new Error('the voice server does not say that it is ready');
  console.log(`::notice::voice: ${done}; TURN ${status.turn ? 'on' : 'off'}.`);
}
