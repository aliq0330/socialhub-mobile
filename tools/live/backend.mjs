/**
 * The whole app on this machine for the live tools: a real Postgres with every migration behind a pretend Supabase, the rooms relay and the voice server
 * as their real Workers, a stand-in for Cloudflare's voice network, and the web build on emulated phones. The build:
 *   EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:18750 EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_local EXPO_PUBLIC_VOICE_URL=ws://127.0.0.1:18752 \
 *   EXPO_PUBLIC_GAMES_URL= npx expo export -p web --output-dir <dist>      (garments not deployed yet: docs/ONLINE-FILES.md)
 * The database: `createdb`, the shims `supabase/verification/shim*.sql` (with `shim_net.sql`), every migration in order.
 */
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createDefaultCreatorConfig } from '../../src/features/avatar/creator3d/engine/config.ts';
import { creatorRowDefaults, toStoredDocument } from '../../src/features/avatar/creator3d/services/creatorService.ts';
import { handle as referee } from '../../supabase/functions/game-referee/handler.ts';
import { liveDb, token } from '../games/live-db.mjs';
import { startWorker } from '../games/worker.mjs';
import { startSfu } from '../voice/sfu.mjs';

/** The whole screen of a phone held upright. */
const whole = ({ screen, viewport: v }) => { const s = screen ?? v; return v.width > v.height ? { width: Math.max(s.width, s.height), height: Math.min(s.width, s.height) } : { width: Math.min(s.width, s.height), height: Math.max(s.width, s.height) }; };
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const P = 18750;
const RELAY = 'wss://socialhub-rooms.aliq0330.workers.dev';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const until = async (fn, ms = 15_000) => { const t0 = Date.now(); for (;;) { if (await fn().catch(() => false)) return true; if (Date.now() - t0 > ms) return false; await sleep(100); } };

/** Two men and two women who are easy to tell apart. */
export const LOOKS = [
  ['male', { top: 'male_top_utility_jacket', bottom: 'male_bottom_washed_jeans', shoes: 'male_shoes_white_sneakers', hair: 'male_hair_brown_short' }],
  ['female', { top: 'female_top_yellow_tee', bottom: 'female_bottom_blue_skinny_jeans', shoes: 'female_shoes_purple_high_tops', hair: 'female_hair_long_brown' }],
  ['male', { top: 'male_top_viking_tunic', bottom: 'male_bottom_viking_trousers', shoes: 'male_shoes_viking_boots', hair: 'male_hair_viking_helmet' }],
];

export async function startApp({ database, dist, out }) {
  // a Worker left over from a run that was cut off would answer in the place of the new one, with another secret
  for (const port of [P + 2, P + 3]) if (await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) }).then(() => true, (e) => e.name === 'TimeoutError')) throw new Error(`port ${port} is taken: stop the Worker of an earlier run`);
  // the judge of the table games, as its Edge Function (the build has no address of the games server)
  const db = await liveDb(database, P, { 'game-referee': (req) => referee(req, { url: 'http://db', serviceKey: 'k' }, (u, i) => db.service(u, i)) });
  const sfu = startSfu(P + 1);
  const pushSecret = randomBytes(32).toString('hex');
  const [voice, rooms] = await Promise.all([
    startWorker(P + 2, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', SFU_APP: 'app', SFU_SECRET: 'secret', SFU_URL: sfu.url }, null, 'voice'),
    startWorker(P + 3, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', LIVE_PUSH_SECRET: pushSecret }, null, 'rooms'),
  ]);
  await db.admin(`delete from public.live_link; insert into public.live_link (url, secret, enabled) values ('http://127.0.0.1:${P + 3}/push', '${pushSecret}', true);`);
  // pg_net's part: the shim writes down what is to be posted, this posts it
  let carrying = true;
  let last = Number(await db.admin('select coalesce(max(id), 0) from net.sent;'));
  void (async () => {
    while (carrying) {
      const rows = JSON.parse(await db.admin(`select coalesce(json_agg(s order by id), '[]') from net.sent s where id > ${last};`).catch(() => '[]'));
      for (const r of rows) { last = r.id; await fetch(r.url, { method: 'POST', headers: r.headers, body: JSON.stringify(r.body) }).catch(() => undefined); }
      await sleep(40);
    }
  })();
  const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.webp': 'image/webp', '.json': 'application/json' };
  const web = createServer((q, s) => {
    let f = path.join(dist, path.normalize(decodeURIComponent(q.url.split('?')[0])));
    if (!existsSync(f) || statSync(f).isDirectory()) f = path.join(dist, 'index.html');
    s.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
    // the app only takes an encrypted relay as its address: the build has the real one in it, this machine puts its own there
    if (/\.js$/.test(f)) return void s.end(readFileSync(f, 'utf8').replaceAll(RELAY, `ws://127.0.0.1:${P + 3}`));
    createReadStream(f).pipe(s);
  }).listen(P + 4);
  process.env.WRANGLER_REGISTRY_PATH ??= mkdtempSync(path.join(tmpdir(), 'live-registry-'));
  const browser = await chromium.launch({ args: [...(process.env.JITLESS ? ['--js-flags=--jitless'] : []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  let failed = 0;
  let passed = 0;
  return {
    db, browser,
    check(name, ok, info = '') { if (ok) passed += 1; else failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); },
    /** Somebody with an avatar of their own. */
    async person(name, look = null) {
      const id = await db.person(name);
      if (look) {
        const config = { ...createDefaultCreatorConfig(look[0]), ...look[1] };
        const row = creatorRowDefaults(config);
        await db.admin(`insert into public.avatars (user_id, character_type, body_model_id, creator_config) values ('${id}', '${row.character_type}', '${row.body_model_id}', '${JSON.stringify(toStoredDocument(config, name))}'::jsonb) on conflict (user_id) do update set creator_config = excluded.creator_config;`);
      }
      return id;
    },
    friends: (a, b) => db.admin(`insert into public.friendships (requester_id, addressee_id, status, responded_at) values ('${a}', '${b}', 'accepted', now());`),
    /** The app opened by this person at this address, on the whole screen of the phone (an app has no browser bars). */
    async phone(user, where, { device = 'iPhone 14', theme = 'dark', language = 'tr-TR', before = null } = {}) {
      const c = await browser.newContext({ ...devices[device], viewport: whole(devices[device]), locale: language, colorScheme: theme });
      await c.route((u) => !['127.0.0.1', 'localhost'].includes(u.hostname), (r) => r.abort());
      const u = { id: user, aud: 'authenticated', role: 'authenticated', email: 'l@x.co', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
      const session = { access_token: token(user), refresh_token: 'r', token_type: 'bearer', expires_in: 360_000, expires_at: Math.floor(Date.now() / 1000) + 360_000, user: u };
      await c.addInitScript((s) => localStorage.setItem('sb-127-auth-token', s), JSON.stringify(session));
      // the account says how the app looks, not the phone
      await db.admin(`insert into public.user_settings (user_id, theme) values ('${user}', '${theme}') on conflict (user_id) do update set theme = excluded.theme;`);
      const page = await c.newPage();
      if (before) await before(page);
      page.setDefaultTimeout(12_000);
      page.on('pageerror', (e) => console.log('     page error', String(e).slice(0, 300)));
      await page.goto(`http://localhost:${P + 4}${where}`);
      return page;
    },
    shot: (page, name) => page.screenshot({ path: path.join(out, `${name}.png`), timeout: 60_000 }),
    async stop() {
      carrying = false;
      await browser.close();
      voice.stop();
      rooms.stop();
      web.close();
      web.closeAllConnections();
      db.stop();
      console.log(failed ? `\n${failed} of ${passed + failed} failed` : `\nall ${passed} passed`);
      process.exit(failed ? 1 : 0);
    },
  };
}
