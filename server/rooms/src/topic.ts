import { parseTopic, readTopicFrame, type Topic as Name } from '../../../src/core/relay/topics.ts';
import { CLOSE_EXTRA_SESSION, CLOSE_NOT_MEMBER, CLOSE_STALE, CLOSE_TOKEN_EXPIRED, CLOSE_TOO_FAST, PING, PONG, RELAY_SUBPROTOCOL, userIdOfToken } from '../../../src/core/relay/wire.ts';

import { topicAccess, type AccessEnv } from './access.ts';
import { take, type Buckets } from './limits.ts';

/** People of one game room, spectators included. */
const MAX_SOCKETS = 120;
/** Sockets one person keeps (a reconnect leaves a dead one behind for a moment). */
const MAX_PER_USER = 3;
/** Ghosts send 5 to 10 packets a second, a pen 9. */
const RATE_PER_SECOND = 25;
const BURST = 60;
/** A new token makes the topic ask the database; the app sends one every five minutes. */
const ASK_PER_SECOND = 0.05;
const ASK_BURST = 3;
/** A phone that cannot keep up loses pictures instead of growing an endless queue: checked by silence (the app pings every 10 s). */
const STALE_MS = 45_000;
const SWEEP_MS = 30_000;
const CHECKS_PER_SWEEP = 20;
const RECHECK_MS = 5 * 60_000;

interface Meta {
  id: string;
  u: string;
  name: string;
  /** Joined at. */
  j: number;
  /** When the permission was last confirmed. */
  c: number;
}

/** One topic: what one phone sends, the others get. Nothing is stored except each socket's token while it is open. */
export class Topic implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: AccessEnv;
  private readonly buckets: Buckets = new Map();
  private readonly asks: Buckets = new Map();

  constructor(ctx: DurableObjectState, env: AccessEnv) {
    this.ctx = ctx;
    this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  /** Called by the Worker only, after the database said yes. */
  async fetch(request: Request): Promise<Response> {
    const h = request.headers;
    const u = h.get('x-user') ?? '';
    const sockets = this.open();
    if (sockets.length >= MAX_SOCKETS) return new Response('topic full', { status: 503 });
    const mine = sockets.filter((s) => s.meta.u === u).sort((a, b) => a.meta.j - b.meta.j);
    for (const old of mine.slice(0, Math.max(0, mine.length - (MAX_PER_USER - 1)))) await this.drop(old.ws, CLOSE_EXTRA_SESSION, 'too many sessions');

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    const now = Date.now();
    const meta: Meta = { id: crypto.randomUUID(), u, name: h.get('x-topic') ?? '', j: now, c: now };
    // Accepted before anything is awaited: a sweep that runs meanwhile sees the socket and does not clear the storage.
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(meta);
    await this.ctx.storage.put(`t:${meta.id}`, h.get('x-token') ?? '');
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + SWEEP_MS);
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': RELAY_SUBPROTOCOL } });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const meta = ws.deserializeAttachment() as Meta | null;
    const topic = meta && parseTopic(meta.name);
    if (!meta || !topic || typeof message !== 'string') return;
    if (!take(this.buckets, meta.id, RATE_PER_SECOND, BURST)) return this.drop(ws, CLOSE_TOO_FAST, 'too fast');
    const f = readTopicFrame(message, topic, meta.u);
    if (!f) return;
    if (f.kind === 'x') {
      for (const s of this.open()) if (s.ws !== ws) this.send(s.ws, message);
      return;
    }
    if (!take(this.asks, meta.id, ASK_PER_SECOND, ASK_BURST) || userIdOfToken(f.token) !== meta.u) return;
    if ((await this.access(meta, topic, f.token)) === 'yes') await this.ctx.storage.put(`t:${meta.id}`, f.token);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.drop(ws, 1000, 'bye');
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.drop(ws, 1000, 'bye');
  }

  /** Removes sockets that went silent and people who may no longer be here. */
  async alarm(): Promise<void> {
    const now = Date.now();
    for (const s of this.open()) {
      const last = this.ctx.getWebSocketAutoResponseTimestamp(s.ws)?.getTime() ?? s.meta.j;
      if (now - last > STALE_MS) await this.drop(s.ws, CLOSE_STALE, 'silent');
    }
    const due = this.open().filter((s) => now - s.meta.c >= RECHECK_MS).sort((a, b) => a.meta.c - b.meta.c).slice(0, CHECKS_PER_SWEEP);
    for (const { ws, meta } of due) {
      const topic = parseTopic(meta.name);
      const token = await this.ctx.storage.get<string>(`t:${meta.id}`);
      const access = topic && token ? await this.access(meta, topic, token) : 'no';
      if (access === 'no') await this.drop(ws, CLOSE_NOT_MEMBER, 'not allowed');
      else if (access === 'expired') await this.drop(ws, CLOSE_TOKEN_EXPIRED, 'token expired');
      // `unknown` (Supabase not reachable) keeps the person in: asked again at the next sweep.
      else if (access === 'yes') ws.serializeAttachment({ ...meta, c: Date.now() });
    }
    if (this.open().length > 0) await this.ctx.storage.setAlarm(now + SWEEP_MS);
    else await this.ctx.storage.deleteAll();
  }

  private access(meta: Meta, topic: Name, token: string): ReturnType<typeof topicAccess> {
    return topicAccess(this.env, token, meta.name, topic, meta.u);
  }

  private open(): { ws: WebSocket; meta: Meta }[] {
    const out: { ws: WebSocket; meta: Meta }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() as Meta | null;
      if (meta && ws.readyState === WebSocket.READY_STATE_OPEN) out.push({ ws, meta });
    }
    return out;
  }

  private send(ws: WebSocket, data: string): void {
    try {
      ws.send(data);
    } catch {
      // closing: its close handler cleans up
    }
  }

  private async drop(ws: WebSocket, code: number, reason: string): Promise<void> {
    const meta = ws.deserializeAttachment() as Meta | null;
    try {
      ws.close(code, reason);
    } catch {
      // already closed
    }
    if (!meta) return;
    this.buckets.delete(meta.id);
    this.asks.delete(meta.id);
    await this.ctx.storage.delete(`t:${meta.id}`);
  }
}
