import { hintFrame, type Hint } from '../../../src/core/relay/hints.ts';
import { isHintTopic, parseTopic, readTopicFrame, type Topic as Name } from '../../../src/core/relay/topics.ts';
import { CLOSE_EXTRA_SESSION, CLOSE_NOT_MEMBER, CLOSE_STALE, CLOSE_TOKEN_EXPIRED, CLOSE_TOO_FAST, PING, PONG, RELAY_SUBPROTOCOL, userIdOfToken } from '../../../src/core/relay/wire.ts';

import { topicAccess, type AccessEnv } from './access.ts';
import { take, type Buckets } from './limits.ts';

/** People of one game room, spectators included; a channel of a community may have many more readers. */
const MAX_SOCKETS = { ghost: 120, lobby: 40, draw: 120, game: 120, venue: 250, inbox: 5, chat: 1000, crew: 16, crowd: 16 } as const;
/** Sockets one person keeps (a reconnect leaves a dead one behind for a moment). */
const MAX_PER_USER = 3;
/** Ghosts send 5 to 10 packets a second, a pen 9. */
const RATE_PER_SECOND = 25;
const BURST = 60;
/** A person typing says so every few seconds. */
const QUIET_RATE = 2;
const QUIET_BURST = 20;
/** A new token makes the topic ask the database; the app sends one every five minutes. */
const ASK_PER_SECOND = 0.05;
const ASK_BURST = 3;
/** A phone that cannot keep up loses pictures instead of growing an endless queue: checked by silence (the app pings every 10 s). */
const STALE_MS = 45_000;
const SWEEP_MS = 30_000;
const CHECKS_PER_SWEEP = 20;
/** How long a permission is believed. The database says at once when somebody is removed from a group (`push`). */
const RECHECK_MS = { ghost: 5 * 60_000, lobby: 60_000, draw: 5 * 60_000, game: 5 * 60_000, chat: 5 * 60_000, venue: 2 * 60_000, inbox: 15 * 60_000, crew: 5 * 60_000, crowd: 5 * 60_000 } as const;
/** An inbox is open as long as the app is: it wakes only for its permission checks, not every half minute. */
const sweepOf = (topic: Name): number => (isHintTopic(topic) ? RECHECK_MS[topic.kind] : SWEEP_MS);

interface Meta {
  id: string;
  u: string;
  name: string;
  /** Joined at. */
  j: number;
  /** When the permission was last confirmed. */
  c: number;
}

/** One topic: what one phone sends, or the database (`push`), the others get. Nothing is stored except each socket's token while it is open. */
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
    if (request.method === 'POST') return this.push((await request.json()) as Hint[]);
    const h = request.headers;
    const u = h.get('x-user') ?? '';
    const topic = parseTopic(h.get('x-topic') ?? '');
    if (!topic) return new Response('not found', { status: 404 });
    const sockets = this.open();
    if (sockets.length >= MAX_SOCKETS[topic.kind]) return new Response('topic full', { status: 503 });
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
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + sweepOf(topic));
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': RELAY_SUBPROTOCOL } });
  }

  /** Hints of the database, in their order. Somebody who was removed hears that and is then disconnected. */
  private async push(hints: Hint[]): Promise<Response> {
    for (const h of hints) {
      const text = hintFrame(h.e, h.p);
      for (const s of this.open()) if (!h.x?.includes(s.meta.u)) this.send(s.ws, text);
      if (h.e === 'membership' && h.p.removed === true) for (const s of this.open()) if (s.meta.u === h.p.user_id) await this.drop(s.ws, CLOSE_NOT_MEMBER, 'removed');
    }
    return new Response(null, { status: 204 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const meta = ws.deserializeAttachment() as Meta | null;
    const topic = meta && parseTopic(meta.name);
    if (!meta || !topic || typeof message !== 'string') return;
    const quiet = isHintTopic(topic);
    if (!take(this.buckets, meta.id, quiet ? QUIET_RATE : RATE_PER_SECOND, quiet ? QUIET_BURST : BURST)) return this.drop(ws, CLOSE_TOO_FAST, 'too fast');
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
    const [first] = this.open();
    const kind = first && parseTopic(first.meta.name);
    if (!kind) return this.ctx.storage.deleteAll();
    const waiting = this.open().filter((s) => now - s.meta.c >= RECHECK_MS[kind.kind] - 1000).sort((a, b) => a.meta.c - b.meta.c);
    const due = waiting.slice(0, CHECKS_PER_SWEEP);
    for (const { ws, meta } of due) {
      const topic = parseTopic(meta.name);
      const token = await this.ctx.storage.get<string>(`t:${meta.id}`);
      const access = topic && token ? await this.access(meta, topic, token) : 'no';
      if (access === 'no') await this.drop(ws, CLOSE_NOT_MEMBER, 'not allowed');
      else if (access === 'expired') await this.drop(ws, CLOSE_TOKEN_EXPIRED, 'token expired');
      // `unknown` (Supabase not reachable) keeps the person in: asked again at the next sweep.
      else if (access === 'yes') ws.serializeAttachment({ ...meta, c: Date.now() });
    }
    if (this.open().length > 0) await this.ctx.storage.setAlarm(now + (waiting.length > due.length ? SWEEP_MS : sweepOf(kind)));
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
