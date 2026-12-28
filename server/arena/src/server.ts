import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';

import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

import { ArenaHub, MAX_ARENA_MESSAGE, supabaseAdmit } from './arena.ts';

/**
 * The arena games on Node (docs/ARENA.md), the way back from Cloudflare (docs/GAMES-SERVER.md): one process, HTTP for health/status, WebSocket at
 * /arena, results at /arena/result. 60 Hz.
 * Environment: PORT (Render sets it), SUPABASE_URL + SUPABASE_ANON_KEY (public values: they let the server ask who may play).
 */
const PORT = Number(process.env.PORT ?? 8080);
const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? '';
const started = Date.now();

const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

const arena = new ArenaHub(supabaseAdmit(SUPABASE_URL, SUPABASE_ANON_KEY));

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
    res.end(JSON.stringify({ name: 'arena', uptime: Math.round((Date.now() - started) / 1000), arena: arena.stats() }));
    return;
  }
  if (url === '/arena/result') {
    // Who won is no secret; the id is a random uuid only the room and the referee know.
    const session = new URL(req.url ?? '/', 'http://x').searchParams.get('session') ?? '';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(arena.result(session)));
    return;
  }
  res.writeHead(404);
  res.end();
});

const ring = new WebSocketServer({ noServer: true, maxPayload: MAX_ARENA_MESSAGE, perMessageDeflate: false });
http.on('upgrade', (req, socket, head) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path !== '/arena') {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return;
  }
  ring.handleUpgrade(req, socket, head, (ws) => ring.emit('connection', ws, req));
});
const alive = new WeakMap<WebSocket, boolean>();

ring.on('connection', (ws) => {
  alive.set(ws, true);
  const conn = arena.open({
    send: (data) => {
      if (ws.readyState === ws.OPEN) ws.send(data);
    },
    close: (code, reason) => ws.close(code, reason),
    buffered: () => ws.bufferedAmount,
  });
  ws.on('pong', () => alive.set(ws, true));
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    arena.message(conn, data.toString()).catch((e: unknown) => log(`arena message error ${String(e)}`));
  });
  ws.on('close', () => arena.close(conn));
  ws.on('error', () => arena.close(conn));
});

// Dead sockets (phone lost signal without closing).
const heartbeat = setInterval(() => {
  for (const ws of ring.clients) {
    if (!alive.get(ws)) {
      ws.terminate();
      continue;
    }
    alive.set(ws, false);
    ws.ping();
  }
}, 15000);

// The arena's own 60 Hz clock; it costs nothing while nobody plays.
const ARENA_MS = 1000 / 60;
let beat = performance.now();
const arenaLoop = setInterval(() => {
  const now = performance.now();
  if (!arena.busy) {
    beat = now;
    return;
  }
  let n = 0;
  while (now >= beat && n < 6) {
    arena.tick();
    beat += ARENA_MS;
    n++;
  }
  if (now - beat > ARENA_MS * 12) beat = now;
}, 4);

http.listen(PORT, () => log(`arena server listening on :${PORT}`));

function shutdown(): void {
  log('shutting down');
  clearInterval(arenaLoop);
  clearInterval(heartbeat);
  for (const ws of ring.clients) ws.close(1012, 'restart');
  http.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
