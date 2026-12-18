import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';

import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

import { INDUSTRIAL_DISTRICT } from '../../../src/features/games/games/nightfall/engine/map.ts';
import { TICK_HZ } from '../../../src/features/games/games/nightfall/engine/movement.ts';
import { getNav } from '../../../src/features/games/games/nightfall/engine/nav.ts';
import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION } from '../../../src/features/games/games/nightfall/engine/protocol.ts';
import { Hub } from './hub.ts';
import type { Verifier } from './hub.ts';

/**
 * NIGHTFALL server: one Node process, HTTP for health/status, WebSocket at /ws for the game. 30 Hz fixed tick.
 * Environment: PORT (Render sets it), SUPABASE_URL + SUPABASE_ANON_KEY (public values, optional: signed-in players are marked verified).
 * Docs: docs/NIGHTFALL-SERVER.md.
 */
const PORT = Number(process.env.PORT ?? 8080);
const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? '';
const started = Date.now();

const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

/** Checks a Supabase access token with the project's auth endpoint (no secret needed: the anon key is public). */
const verify: Verifier | null =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? async (token) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4000);
        try {
          const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
            headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
            signal: ctrl.signal,
          });
          if (!r.ok) return null;
          const u = (await r.json()) as { id?: unknown };
          return typeof u.id === 'string' ? u.id : null;
        } finally {
          clearTimeout(timer);
        }
      }
    : null;

// The computer players walk on a graph of the map that takes a moment to build: do it now, not while a match is running.
const navStart = performance.now();
const navNodes = getNav(INDUSTRIAL_DISTRICT).nodes.length;
log(`walk graph: ${navNodes} nodes in ${Math.round(performance.now() - navStart)} ms`);

const hub = new Hub(Date.now() & 0x7fffffff, verify, log);

const http = createServer((req, res) => {
  const url = (req.url ?? '/').split('?')[0];
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  if (url === '/' || url === '/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ name: 'nightfall', protocol: PROTOCOL_VERSION, uptime: Math.round((Date.now() - started) / 1000), auth: verify !== null, ...hub.stats() }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false });
const alive = new WeakMap<WebSocket, boolean>();

wss.on('connection', (ws) => {
  ws.binaryType = 'nodebuffer';
  alive.set(ws, true);
  const conn = hub.open({
    send: (data) => {
      if (ws.readyState === ws.OPEN) ws.send(data);
    },
    close: (code, reason) => ws.close(code, reason),
    buffered: () => ws.bufferedAmount,
  });
  ws.on('pong', () => alive.set(ws, true));
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    hub.message(conn, data.toString()).catch((e: unknown) => log(`message error ${String(e)}`));
  });
  ws.on('close', () => hub.close(conn));
  ws.on('error', () => hub.close(conn));
});

// Dead sockets (phone lost signal without closing).
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.get(ws)) {
      ws.terminate();
      continue;
    }
    alive.set(ws, false);
    ws.ping();
  }
}, 15000);

// Fixed 30 Hz tick with catch-up (at most 5 ticks per wake so a stall does not spiral).
const STEP_MS = 1000 / TICK_HZ;
let next = performance.now();
let ticks = 0;
let slowTicks = 0;
const loop = setInterval(() => {
  const now = performance.now();
  let n = 0;
  while (now >= next && n < 5) {
    const t0 = performance.now();
    hub.step();
    if (performance.now() - t0 > STEP_MS * 0.5) slowTicks++;
    next += STEP_MS;
    n++;
    ticks++;
  }
  if (now - next > STEP_MS * 10) next = now;
}, 4);

setInterval(() => {
  const s = hub.stats();
  if (s.sockets || s.rooms) log(`stats rooms=${s.rooms} players=${s.players} matches=${s.matches} sockets=${s.sockets} ticks=${ticks} slow=${slowTicks}`);
  slowTicks = 0;
}, 60000);

http.listen(PORT, () => log(`nightfall server listening on :${PORT} (ws path /ws, protocol ${PROTOCOL_VERSION}, auth ${verify ? 'on' : 'off'})`));

function shutdown(): void {
  log('shutting down');
  clearInterval(loop);
  clearInterval(heartbeat);
  for (const ws of wss.clients) ws.close(1012, 'restart');
  http.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
