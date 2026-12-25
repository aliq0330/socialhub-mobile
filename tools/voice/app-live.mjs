/**
 * The app itself on three "phones" in one game room, talking (docs/VOICE.md §8): the web build, the voice and games Workers, the referee and a real
 * Postgres on this machine. The microphones are Chromium's made-up device, which beeps once a second.
 *   EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:18750 EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_local EXPO_PUBLIC_VOICE_URL=ws://127.0.0.1:18752 \
 *   EXPO_PUBLIC_GAMES_URL=ws://127.0.0.1:18753 npx expo export -p web --output-dir <dist>
 *   node tools/voice/app-live.mjs <database> <dist> <folder for pictures> [game=sketch] [sideways]
 */
import { createReadStream, existsSync, mkdtempSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { handle as bank } from '../../supabase/functions/okey-bank/handler.ts';
import { handle as referee } from '../../supabase/functions/game-referee/handler.ts';
import { liveDb, token } from '../games/live-db.mjs';
import { startWorker } from '../games/worker.mjs';

import { startSfu } from './sfu.mjs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const [DB, DIST, OUT, GAME = 'sketch', SIDEWAYS] = process.argv.slice(2);
const P = 18750;
const SECRET = 'x'.repeat(48);
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed += 1; console.log(ok ? '  PASS' : '  FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 900)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 15_000) => { const t0 = Date.now(); for (;;) { if (await fn().catch(() => false)) return true; if (Date.now() - t0 > ms) return false; await sleep(100); } };
process.env.WRANGLER_REGISTRY_PATH = mkdtempSync(path.join(tmpdir(), 'voice-registry-'));

const db = await liveDb(DB, P, {
  'okey-bank': (q) => bank(q, { url: 'http://db', serviceKey: 'k', secret: SECRET }, db.service),
  'game-referee': (q) => referee(q, { url: 'http://db', serviceKey: 'k', arena: `http://127.0.0.1:${P + 3}/arena`, table: `http://127.0.0.1:${P + 3}/table`, tableSecret: SECRET }, (u, i) => (String(u).startsWith('http://127.0.0.1') ? fetch(u, i) : db.service(u, i))),
});
const sfu = startSfu(P + 1);
const [voice, games] = await Promise.all([
  startWorker(P + 2, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', SFU_APP: 'app', SFU_SECRET: 'secret', SFU_URL: sfu.url }, null, 'voice'),
  startWorker(P + 3, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: 'anon', OKEY_BANK_SECRET: SECRET }),
]);
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.webp': 'image/webp', '.json': 'application/json' };
const web = createServer((q, s) => {
  let f = path.join(DIST, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!existsSync(f) || statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
  s.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
  createReadStream(f).pipe(s);
}).listen(P + 4);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

const NAMES = ['Ayşe', 'Mehmet Can', 'Zeynep'];
const people = await Promise.all(NAMES.slice(0, SIDEWAYS ? 2 : 3).map((n) => db.person(n)));
const room = await db.room(GAME, people);
async function phone(user) {
  const c = await browser.newContext({ ...devices[SIDEWAYS ? 'iPhone 14 landscape' : 'iPhone 14'], locale: 'tr-TR' });
  await c.route((u) => !['127.0.0.1', 'localhost'].includes(u.hostname), (r) => r.abort());
  const u = { id: user, aud: 'authenticated', role: 'authenticated', email: 'l@x.co', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  const session = { access_token: token(user), refresh_token: 'r', token_type: 'bearer', expires_in: 360_000, expires_at: Math.floor(Date.now() / 1000) + 360_000, user: u };
  await c.addInitScript((s) => { for (const k of ['sb-127-auth-token']) localStorage.setItem(k, s); }, JSON.stringify(session));
  const page = await c.newPage();
  page.on('pageerror', (e) => console.log('     page error', String(e).slice(0, 300)));
  await page.goto(`http://localhost:${P + 4}/games/room/${room}`);
  return page;
}
const mic = (p) => p.getByRole('switch', { name: 'Mikrofonum' });
const isOn = async (p) => (await mic(p).getAttribute('aria-checked')) === 'true' && (await mic(p).getAttribute('aria-busy')) !== 'true';
const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`) });

try {
  const phones = await Promise.all(people.map(phone));
  const [a, b, c] = phones;
  const there = await Promise.all(phones.map((p) => until(() => mic(p).isVisible(), 25_000)));
  check('the microphone button is on every phone', there.every(Boolean), there);
  await shot(a, '1-lobby');
  if (!there[0]) console.log((await a.evaluate(() => document.body.innerText)).slice(0, 500));
  check('and closed', (await Promise.all(phones.map((p) => mic(p).getAttribute('aria-checked')))).every((v) => v !== 'true'));
  // Three phones drawing a 3D game without a graphics card are too slow for all of it: sideways only shows how it looks.
  if (!SIDEWAYS) {
    await mic(a).tap();
    check('a tap opens it', await until(() => isOn(a)));
    check('the others see the name of who is talking', (await until(() => b.getByText('Ayşe').last().isVisible())) && (await until(async () => (await b.locator('audio').count()) === 1)));
    await sleep(1200);
    await shot(b, '2-hearing');
    await b.getByRole('button', { name: /mikrofon açık/ }).tap();
    await sleep(900);
    await shot(b, '3-people');
    await b.getByRole('button', { name: 'Ayşe adlı kişiyi sustur' }).tap();
    check('silenced: her voice no longer sounds here', await until(async () => (await b.locator('audio').count()) === 0));
    await b.getByRole('button', { name: 'Ayşe adlı kişinin sesini aç' }).tap();
    await b.keyboard.press('Escape');
    await b.getByRole('button', { name: /[Kk]apat/ }).last().tap().catch(() => undefined);
    await Promise.all([b, c].map((p) => mic(p).tap({ timeout: 5000 })));
  } else await mic(a).tap({ timeout: 60_000, noWaitAfter: true });
  await db.start(room, people);
  await sleep(SIDEWAYS ? 20_000 : 5000);
  await Promise.all(phones.map((p, i) => shot(p, `4-match-${i}`)));
  if (!SIDEWAYS) check('the microphones stay open into the match', (await Promise.all(phones.map(isOn))).every(Boolean));
  if (!SIDEWAYS) {
    const box = await mic(a).boundingBox();
    await a.mouse.move(box.x + 20, box.y + 20);
    await a.mouse.down();
    const { width, height } = a.viewportSize();
    await a.mouse.move(width / 2, height * 0.6, { steps: 8 });
    await a.mouse.move(width - 60, height * 0.75, { steps: 8 });
    await a.mouse.up();
    await sleep(900);
    const moved = await mic(a).boundingBox();
    check('it can be dragged to the other side, and dragging does not switch it', moved.x > width * 0.75 && moved.y > height * 0.4 && (await isOn(a)), moved);
    await shot(a, '5-moved');
    await a.reload();
    check('after a new start it is where it was, and the microphone is closed', (await until(async () => (await mic(a).boundingBox()).x > width * 0.75, 25_000)) && !(await isOn(a)));
  }
} catch (e) {
  failed += 1;
  console.log('  FAIL', e.stack.slice(0, 900));
} finally {
  await browser.close();
  voice.stop();
  games.stop();
  web.close();
  web.closeAllConnections();
  db.stop();
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
