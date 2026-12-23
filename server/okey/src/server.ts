import { randomUUID, randomInt } from 'node:crypto';
import { createServer } from 'node:http';

import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

import { RoomManager } from '../../../src/features/okey/room/manager.ts';
import type { Conn, Env, Identity } from '../../../src/features/okey/room/manager.ts';
import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION, parseClientMsg } from '../../../src/features/okey/room/protocol.ts';
import type { ServerMsg } from '../../../src/features/okey/room/protocol.ts';
import { SupabasePersistence } from './persistence.ts';

/**
 * SocialHub Okey server: one Node process, HTTP for health/status, a WebSocket at /ws. The rules and the table logic are the shared
 * code in src/features/okey (engine + room manager); this file only does sockets, sign-in and storage.
 *
 * Environment: PORT, SUPABASE_URL + SUPABASE_ANON_KEY (public values: used to check a player's session token and read the profile),
 * SUPABASE_SERVICE_ROLE_KEY (SECRET, set in the hosting dashboard only: stores tables and results, and is needed for chip tables; optional),
 * OKEY_ALLOW_GUESTS=1 (development and automated tests only: lets a client in without a Supabase token; never on production).
 * Docs: docs/OKEY.md.
 */
const PORT = Number(process.env.PORT ?? 8080);
const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const ANON = process.env.SUPABASE_ANON_KEY ?? '';
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const GUESTS = process.env.OKEY_ALLOW_GUESTS === '1';
const started = Date.now();
const log = (m: string) => console.log(`${new Date().toISOString()} ${m}`);

const env: Env = {
  now: () => Date.now(),
  after: (ms, fn) => { const t = setTimeout(fn, ms); return { cancel: () => clearTimeout(t) }; },
  rng: () => randomInt(0, 2 ** 32) / 2 ** 32,
  newId: () => randomUUID(),
  newCode: () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[randomInt(0, a.length)]; return s; },
};
const quick = process.env.OKEY_FAST === '1'; // automated tests: short clocks
const timing = quick ? { turnMs: 8000, graceOfflineMs: 3000, graceAwayMs: 8000, lobbyGraceMs: 3000, handPauseMs: 1500, startCountdownMs: 800, emptyRoomMs: 8000, finishedLingerMs: 5000, botThinkMs: () => 250 } : {};

const store = SUPABASE_URL && SERVICE ? new SupabasePersistence(SUPABASE_URL, SERVICE, log) : null;
const mgr = new RoomManager(env, timing, store, store);

async function verify(token: string): Promise<Identity | null> {
  if (!SUPABASE_URL || !ANON) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` }, signal: ctrl.signal });
    if (!r.ok) return null;
    const u = (await r.json()) as { id?: unknown };
    if (typeof u.id !== 'string') return null;
    let name = 'Player';
    let avatar: string | null = null;
    try {
      const p = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${u.id}&select=username,display_name,avatar_url`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` }, signal: ctrl.signal });
      if (p.ok) {
        const rows = (await p.json()) as { username?: string; display_name?: string | null; avatar_url?: string | null }[];
        const row = rows[0];
        if (row) { name = (row.display_name || row.username || name).slice(0, 30); avatar = typeof row.avatar_url === 'string' ? row.avatar_url : null; }
      }
    } catch { /* the name stays generic */ }
    return { userId: u.id, name, avatar };
  } catch { return null; } finally { clearTimeout(timer); }
}

function cleanName(n: string | null): string {
  const s = (n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);
  return s.length >= 2 ? s : 'Guest';
}

const http = createServer((req, res) => {
  const url = (req.url ?? '/').split('?')[0];
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
  if (url === '/' || url === '/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ name: 'okey', protocol: PROTOCOL_VERSION, uptime: Math.round((Date.now() - started) / 1000), auth: Boolean(SUPABASE_URL && ANON), guests: GUESTS, persistence: store !== null, chips: store !== null, ...mgr.stats() }));
    return;
  }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false });
const alive = new WeakMap<WebSocket, boolean>();
let seq = 0;

wss.on('connection', (ws) => {
  alive.set(ws, true);
  const conn: Conn = {
    id: `c${++seq}`,
    send: (m: ServerMsg) => { if (ws.readyState === ws.OPEN) { if (ws.bufferedAmount > 1_000_000) { ws.terminate(); return; } ws.send(JSON.stringify(m)); } },
    close: () => ws.close(1000, 'bye'),
  };
  let ready = false;
  let hello = false;
  let bad = 0;
  ws.on('pong', () => alive.set(ws, true));
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    const msg = parseClientMsg(data.toString());
    if (!msg) { if (++bad > 20) ws.close(1008, 'bad messages'); if (ready) conn.send({ t: 'err', code: 'bad_message' }); return; }
    if (!ready) {
      if (msg.t !== 'hello' || hello) return;
      hello = true;
      if (msg.v !== PROTOCOL_VERSION) { conn.send({ t: 'err', code: 'bad_version' }); ws.close(1008, 'version'); return; }
      void (async () => {
        let id: Identity | null = null;
        if (msg.token) id = await verify(msg.token);
        else if (GUESTS && !SERVICE) id = { userId: `guest-${cleanName(msg.name)}`, name: cleanName(msg.name), avatar: null }; // test only: the name is the identity, so a client can come back
        if (!id) { conn.send({ t: 'err', code: 'auth_required' }); ws.close(1008, 'auth'); return; }
        if (ws.readyState !== ws.OPEN) return;
        ready = true;
        mgr.attach(conn, id);
      })();
      return;
    }
    if (msg.t === 'hello') return;
    mgr.receive(conn, msg);
  });
  const gone = () => { if (ready) mgr.detach(conn); ready = false; };
  ws.on('close', gone);
  ws.on('error', gone);
});

// Phones that lost signal without closing the socket are found by a missed pong; their seat is then handled by the grace rules.
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.get(ws)) { ws.terminate(); continue; }
    alive.set(ws, false);
    ws.ping();
  }
}, 12_000);

setInterval(() => { const s = mgr.stats(); if (s.conns || s.rooms) log(`stats rooms=${s.rooms} playing=${s.playing} lobby=${s.lobby} sockets=${s.conns}`); }, 60_000);

async function boot(): Promise<void> {
  if (store) {
    try {
      const { snaps } = await store.loadAll();
      const n = mgr.restore(snaps);
      log(`restored ${n} running table(s) from storage`);
    } catch (e) { log(`could not restore tables: ${String(e)}`); }
  } else log('persistence off: no SUPABASE_SERVICE_ROLE_KEY (tables are lost on restart, results are not recorded)');
  http.listen(PORT, () => log(`okey server listening on :${PORT} (ws path /ws, protocol ${PROTOCOL_VERSION}, auth ${SUPABASE_URL && ANON ? 'on' : 'off'}, guests ${GUESTS ? 'ON (test only)' : 'off'})`));
}
void boot();

async function shutdown(): Promise<void> {
  log('shutting down');
  clearInterval(heartbeat);
  try { await store?.flush(); } catch { /* best effort */ }
  for (const ws of wss.clients) ws.close(1012, 'restart');
  http.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 4000).unref();
}
process.on('SIGTERM', () => { void shutdown(); });
process.on('SIGINT', () => { void shutdown(); });
