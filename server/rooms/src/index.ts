/**
 * SocialHub room relay. A phone opens `wss://…/room/<room id>?e=<epoch>` offering the protocols `sh1, <Supabase access token>`.
 * The Worker checks the membership and hands the socket to the room's Durable Object, which relays movement, emotes and control
 * hints between the members and tells them who is here. Nothing is stored except each socket's token while it is open.
 * `/topic/<name>` is the smaller sibling (`topic.ts`): the live pictures of games, and the hints of the database (a new message, a changed
 * game). The database posts its hints to `/push` with a secret both sides know; without that secret the hint topics are closed (503) and
 * the app listens on Supabase Realtime instead.
 */
import {
  AWAY_MS,
  CLOSE_EXTRA_SESSION,
  CLOSE_NOT_MEMBER,
  CLOSE_STALE,
  CLOSE_TOKEN_EXPIRED,
  CLOSE_TOO_FAST,
  PING,
  PONG,
  RELAY_SUBPROTOCOL,
  frame,
  isRoomId,
  presenceOf,
  readClientFrame,
  tokenFromProtocols,
  userIdOfToken,
} from '../../../src/features/world/engine/relayProtocol.ts';
import { MAX_PUSH_BYTES, readHints, type Hint } from '../../../src/core/relay/hints.ts';
import { isHintTopic, parseTopic } from '../../../src/core/relay/topics.ts';
import type { MovePacket } from '../../../src/features/world/engine/protocol.ts';
import type { ControlEvent } from '../../../src/features/world/engine/ports.ts';

import { roomAccess, roomRole, topicAccess, type AccessEnv } from './access.ts';
import { take, type Buckets } from './limits.ts';

export { Topic } from './topic.ts';

export interface Env extends AccessEnv {
  ROOMS: DurableObjectNamespace;
  TOPICS: DurableObjectNamespace;
  /** Set by the deploy: the fingerprint of the code. */
  BUILD?: string;
  /** Shared with the database (`tools/workers/link-live.mjs`). Missing = the database is not connected yet. */
  LIVE_PUSH_SECRET?: string;
}

/** Sockets one room takes (the database caps a room at 200 people). */
const MAX_SOCKETS = 220;
/** Sockets one person keeps in a room (a reconnect leaves a dead one behind for a moment). */
const MAX_PER_USER = 3;
/** A phone sends at most about 13 frames a second; far above that is not the app. */
const RATE_PER_SECOND = 40;
const BURST = 80;
/** Frames that make the room ask the database (token, kick, closing) have their own, much smaller allowance. */
const ASK_PER_SECOND = 0.5;
const ASK_BURST = 10;
/** A socket that has not pinged for this long is gone (the app pings every 10 s). */
const STALE_MS = 45_000;
/** How often the room looks at its sockets, and how many memberships it re-checks each time (Free plan: 50 subrequests a request). */
const SWEEP_MS = 20_000;
const CHECKS_PER_SWEEP = 20;
const RECHECK_MS = 60_000;
/** Spectators get the movement of the room in one frame this often. */
const WATCH_MS = 500;
/** Emotes of one spectator. */
const CHEER_PER_SECOND = 0.7;
const CHEER_BURST = 4;

interface Meta {
  id: string;
  u: string;
  room: string;
  e: number;
  j: number;
  /** When the membership was last confirmed. */
  c: number;
  /** A spectator: without a body, seen by nobody. */
  w?: true;
}

/** Somebody whose app went to the background: their character stays where they stood until `until`. Kept in storage (`w:<user>`), so it survives sleep. */
interface Away {
  u: string;
  e: number;
  j: number;
  room: string;
  token: string;
  until: number;
  packet: MovePacket;
}

/** What the Worker says when the database did not say yes. */
const REFUSED = { no: ['forbidden', 403], expired: ['unauthorized', 401], unknown: ['try again', 503] } as const;

const digest = (text: string): Promise<ArrayBuffer> => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

/** The database's hints: checked, sorted by topic and handed to the topics. */
async function push(request: Request, env: Env): Promise<Response> {
  const secret = env.LIVE_PUSH_SECRET;
  if (!secret) return new Response('not connected', { status: 503 });
  const given = request.headers.get('Authorization') ?? '';
  if (!crypto.subtle.timingSafeEqual(await digest(given), await digest(`Bearer ${secret}`))) return new Response('unauthorized', { status: 401 });
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_PUSH_BYTES) return new Response('too large', { status: 413 });
  const hints = readHints(await request.text());
  if (!hints) return new Response('bad request', { status: 400 });
  const byTopic = new Map<string, Hint[]>();
  for (const h of hints) {
    const topic = parseTopic(h.t);
    if (!topic || !isHintTopic(topic)) continue;
    const list = byTopic.get(h.t);
    if (list) list.push(h);
    else byTopic.set(h.t, [h]);
  }
  const hand = (name: string, list: Hint[]) => env.TOPICS.get(env.TOPICS.idFromName(name)).fetch('https://topic/push', { method: 'POST', body: JSON.stringify(list) });
  // An object that is just restarting fails once; the second try reaches the new one.
  const done = await Promise.allSettled([...byTopic].map(([name, list]) => hand(name, list).catch(() => hand(name, list))));
  const failed = done.filter((d) => d.status === 'rejected').length;
  return new Response(failed ? `${failed} of ${done.length} topics failed` : 'ok', { status: failed ? 500 : 200 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // The build is what `tools/workers/deploy.mjs` compares, so that an unchanged server is not deployed again.
    if (url.pathname === '/health') return new Response(`ok ${env.BUILD ?? 'dev'}`);
    if (url.pathname === '/push') return request.method === 'POST' ? push(request, env) : new Response('not found', { status: 404 });
    const [, kind, name = '', ...rest] = url.pathname.split('/');
    const topic = kind === 'topic' ? parseTopic(name) : null;
    if (rest.length > 0 || !(topic || (kind === 'room' && isRoomId(name)))) return new Response('not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });

    if (topic && isHintTopic(topic) && !env.LIVE_PUSH_SECRET) return new Response('not connected', { status: 503 });

    const token = tokenFromProtocols(request.headers.get('Sec-WebSocket-Protocol'));
    const userId = token && userIdOfToken(token);
    if (!token || !userId) return new Response('unauthorized', { status: 401 });
    // The user id is only believed because Supabase accepts the same token here.
    const role = topic ? null : await roomRole(env, token, name);
    const access = role === 'in' || role === 'watch' ? 'yes' : (role ?? (await topicAccess(env, token, name, topic!, userId)));
    if (access !== 'yes') return new Response(REFUSED[access][0], { status: REFUSED[access][1] });

    // Only this Worker can reach the objects, so they trust these headers.
    const headers = new Headers({ Upgrade: 'websocket', 'x-user': userId, 'x-token': token });
    if (topic) {
      headers.set('x-topic', name);
      return env.TOPICS.get(env.TOPICS.idFromName(name)).fetch('https://topic/join', { headers });
    }
    headers.set('x-room', name);
    if (role === 'watch') headers.set('x-watch', '1');
    headers.set('x-epoch', url.searchParams.get('e') ?? '0');
    return env.ROOMS.get(env.ROOMS.idFromName(name)).fetch('https://room/join', { headers });
  },
};

export class Room implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  /** Token buckets per socket. Lost when the object sleeps, which only happens when nobody is sending. */
  private readonly buckets: Buckets = new Map();
  private readonly asks: Buckets = new Map();
  private readonly away = new Map<string, Away>();
  private readonly cheers: Buckets = new Map();
  /** Where everybody was last, for spectators who come. Lost when the object sleeps: then they are asked (`q`). */
  private readonly last = new Map<string, MovePacket>();
  /** Movement the spectators have not got yet. */
  private readonly pending = new Map<string, MovePacket>();
  private pace: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    void ctx.blockConcurrencyWhile(async () => {
      for (const a of (await ctx.storage.list<Away>({ prefix: 'w:' })).values()) this.away.set(a.u, a);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const h = request.headers;
    const userId = h.get('x-user') ?? '';
    const sockets = this.open();
    if (sockets.length >= MAX_SOCKETS) return new Response('room full', { status: 503 });
    const mine = sockets.filter((s) => s.meta.u === userId).sort((a, b) => a.meta.j - b.meta.j);
    for (const old of mine.slice(0, Math.max(0, mine.length - (MAX_PER_USER - 1)))) this.drop(old.ws, CLOSE_EXTRA_SESSION, 'too many sessions');

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    const now = Date.now();
    const epoch = Number(h.get('x-epoch'));
    const meta: Meta = { id: crypto.randomUUID(), u: userId, room: h.get('x-room') ?? '', e: Number.isSafeInteger(epoch) ? epoch : 0, j: now, c: now, ...(h.get('x-watch') ? { w: true as const } : {}) };
    // Accepted before anything is awaited: a sweep that runs meanwhile sees the socket and does not clear the storage.
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(meta);
    await this.ctx.storage.put(`t:${meta.id}`, h.get('x-token') ?? '');
    await this.endAway(userId);
    if (meta.w) this.welcome(server);
    else {
      this.announce();
      this.send(server, frame('v', this.watchers().length));
    }
    // Those who are away send nothing themselves: the newcomer hears from the room where they stand.
    for (const a of this.waiting()) this.send(server, frame('m', a.packet));
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + SWEEP_MS);
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': RELAY_SUBPROTOCOL } });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const meta = ws.deserializeAttachment() as Meta | null;
    if (!meta || typeof message !== 'string') return;
    if (!take(this.buckets, meta.id, RATE_PER_SECOND, BURST)) return this.drop(ws, CLOSE_TOO_FAST, 'too fast');
    const f = readClientFrame(message, meta.u);
    if (!f) return;
    if (meta.w) {
      // No body to move and nothing to say about the room: an emote now and then.
      if (f.kind === 'e' && take(this.cheers, meta.id, CHEER_PER_SECOND, CHEER_BURST)) this.relay(ws, frame('g', f.packet));
      if (f.kind !== 'a') return;
    }
    if (f.kind === 'm') return this.moved(ws, f.packet);
    if (f.kind === 'e') return this.relay(ws, frame('e', f.packet));
    if (f.kind === 'w') return this.goAway(ws, meta, f.packet);
    const asksDatabase = f.kind === 'a' || f.event.type === 'kicked' || f.event.type === 'room_closed';
    if (asksDatabase && !take(this.asks, meta.id, ASK_PER_SECOND, ASK_BURST)) return;
    if (f.kind === 'c') await this.control(ws, meta, f.event);
    // A refreshed token replaces the stored one only if it is the same person's and still opens the room.
    else if (userIdOfToken(f.token) === meta.u && (await roomAccess(this.env, f.token, meta.room)) === 'yes') await this.ctx.storage.put(`t:${meta.id}`, f.token);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.forget(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.forget(ws);
  }

  /** Removes sockets that went silent and people who are no longer members (kicked, banned, left). */
  async alarm(): Promise<void> {
    const now = Date.now();
    for (const s of this.open()) {
      const last = this.ctx.getWebSocketAutoResponseTimestamp(s.ws)?.getTime() ?? s.meta.j;
      if (now - last > STALE_MS) this.drop(s.ws, CLOSE_STALE, 'silent');
    }
    const due = this.open()
      .filter((s) => now - s.meta.c >= RECHECK_MS)
      .sort((a, b) => a.meta.c - b.meta.c)
      .slice(0, CHECKS_PER_SWEEP);
    for (const s of due) await this.recheck(s.ws, s.meta);
    const expired = [...this.away.values()].filter((a) => a.until <= now);
    for (const a of expired) await this.endAway(a.u);
    if (expired.length > 0) this.announce();
    const next = Math.min(this.open().length > 0 ? now + SWEEP_MS : Infinity, ...[...this.away.values()].map((a) => a.until));
    if (next < Infinity) await this.ctx.storage.setAlarm(next);
    else await this.ctx.storage.deleteAll();
  }

  // ---- inside ----

  private open(): { ws: WebSocket; meta: Meta }[] {
    const out: { ws: WebSocket; meta: Meta }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() as Meta | null;
      if (meta && ws.readyState === WebSocket.READY_STATE_OPEN) out.push({ ws, meta });
    }
    return out;
  }

  private watchers(): { ws: WebSocket; meta: Meta }[] {
    return this.open().filter((s) => s.meta.w);
  }

  /** A spectator comes: who is here, where they stand, and one more is counted. */
  private welcome(ws: WebSocket): void {
    const bodies = this.open().filter((s) => !s.meta.w);
    this.send(ws, frame('p', presenceOf(bodies.map((s) => s.meta), this.waiting())));
    const known = bodies.flatMap((s) => this.last.get(s.meta.u) ?? []);
    if (known.length > 0) this.send(ws, frame('n', known));
    for (const s of bodies) if (!this.last.has(s.meta.u)) this.send(s.ws, frame('q', 1));
    this.count();
  }

  private count(without?: WebSocket): void {
    const all = this.open().filter((s) => s.ws !== without);
    const data = frame('v', all.filter((s) => s.meta.w).length);
    for (const s of all) this.send(s.ws, data);
  }

  /** Players see every step at once, spectators a picture of the whole room twice a second. */
  private moved(from: WebSocket, packet: MovePacket): void {
    this.last.set(packet.u, packet);
    const data = frame('m', packet);
    let watched = false;
    for (const s of this.open()) {
      if (s.meta.w) watched = true;
      else if (s.ws !== from) this.send(s.ws, data);
    }
    if (!watched) return;
    this.pending.set(packet.u, packet);
    this.pace ??= setTimeout(() => {
      this.pace = null;
      const all = frame('n', [...this.pending.values()]);
      this.pending.clear();
      for (const s of this.watchers()) this.send(s.ws, all);
    }, WATCH_MS);
  }

  private waiting(): Away[] {
    const now = Date.now();
    return [...this.away.values()].filter((a) => a.until > now);
  }

  /** The app goes to the background: the socket ends, the character stays for `AWAY_MS`. Not when the person is also here from another device. */
  private async goAway(ws: WebSocket, meta: Meta, packet: MovePacket): Promise<void> {
    if (!this.open().some((s) => s.ws !== ws && s.meta.u === meta.u)) {
      const now = Date.now();
      const a: Away = { u: meta.u, e: meta.e, j: meta.j, room: meta.room, token: '', until: now + AWAY_MS, packet };
      this.away.set(meta.u, a);
      this.moved(ws, packet);
      a.token = (await this.ctx.storage.get<string>(`t:${meta.id}`)) ?? '';
      // They may have come back while the token was read.
      if (this.away.get(meta.u) === a) {
        await this.ctx.storage.put(`w:${meta.u}`, a);
        const alarm = await this.ctx.storage.getAlarm();
        if (alarm === null || alarm > a.until) await this.ctx.storage.setAlarm(a.until);
      }
    }
    this.drop(ws, 1000, 'away');
  }

  private async endAway(userId: string): Promise<void> {
    if (this.away.delete(userId)) await this.ctx.storage.delete(`w:${userId}`);
  }

  private release(id: string): void {
    this.buckets.delete(id);
    this.asks.delete(id);
    this.cheers.delete(id);
  }

  private send(ws: WebSocket, data: string): void {
    try {
      ws.send(data);
    } catch {
      // closing: its close handler cleans up
    }
  }

  private relay(from: WebSocket, data: string): void {
    for (const s of this.open()) if (s.ws !== from) this.send(s.ws, data);
  }

  private announce(without?: WebSocket): void {
    const sockets = this.open().filter((s) => s.ws !== without);
    const data = frame('p', presenceOf(sockets.filter((s) => !s.meta.w).map((s) => s.meta), this.waiting()));
    for (const u of [...this.last.keys()]) if (!sockets.some((s) => s.meta.u === u && !s.meta.w)) this.last.delete(u);
    for (const s of sockets) this.send(s.ws, data);
  }

  /**
   * `kicked` and `room_closed` end another person's visit, so they are relayed only when the database agrees: the target is no longer a
   * member, or (closing marks everybody as gone) the sender no longer is. The other hints only make phones read the database again.
   */
  private async control(from: WebSocket, meta: Meta, event: ControlEvent): Promise<void> {
    if (event.type === 'kicked') {
      const targets = this.open().filter((s) => s.meta.u === event.userId);
      for (const t of targets) if ((await this.access(t.meta)) !== 'no') return;
      const gone = this.away.get(event.userId);
      if (gone && (await roomAccess(this.env, gone.token, gone.room)) !== 'no') return;
      this.relay(from, frame('c', event));
      for (const t of targets) this.drop(t.ws, CLOSE_NOT_MEMBER, 'removed');
      if (gone) {
        await this.endAway(event.userId);
        this.announce();
      }
      return;
    }
    if (event.type === 'room_closed' && (await this.access(meta)) !== 'no') return;
    this.relay(from, frame('c', event));
  }

  private async access(meta: Meta): ReturnType<typeof roomAccess> {
    const token = await this.ctx.storage.get<string>(`t:${meta.id}`);
    return token ? roomAccess(this.env, token, meta.room) : 'unknown';
  }

  private async recheck(ws: WebSocket, meta: Meta): Promise<void> {
    const token = await this.ctx.storage.get<string>(`t:${meta.id}`);
    const role = token ? await roomRole(this.env, token, meta.room) : 'unknown';
    // From the spectators into the room or back: the phone comes again as what it is now.
    const access = role === 'in' || role === 'watch' ? ((role === 'watch') === !!meta.w ? 'yes' : 'no') : role;
    if (access === 'no') this.drop(ws, CLOSE_NOT_MEMBER, 'removed');
    else if (access === 'expired') this.drop(ws, CLOSE_TOKEN_EXPIRED, 'token expired');
    // `unknown` (Supabase not reachable) keeps the person in: it is asked again at the next sweep.
    else if (access === 'yes') ws.serializeAttachment({ ...meta, c: Date.now() });
  }

  private drop(ws: WebSocket, code: number, reason: string): void {
    const meta = ws.deserializeAttachment() as Meta | null;
    try {
      ws.close(code, reason);
    } catch {
      // already closing
    }
    if (meta) {
      this.release(meta.id);
      this.ctx.waitUntil(this.ctx.storage.delete(`t:${meta.id}`));
    }
    if (meta?.w) this.count(ws); else this.announce(ws);
  }

  private async forget(ws: WebSocket): Promise<void> {
    const meta = ws.deserializeAttachment() as Meta | null;
    try {
      ws.close(1000, 'bye');
    } catch {
      // already closed
    }
    if (meta) {
      this.release(meta.id);
      await this.ctx.storage.delete(`t:${meta.id}`);
    }
    if (meta?.w) this.count(ws); else this.announce(ws);
  }
}
