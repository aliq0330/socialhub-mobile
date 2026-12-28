/**
 * SocialHub voice (docs/VOICE.md). A phone opens `wss://…/voice/<game room id>?k=<start of the app>` (`/voice/room/<id>`: a venue, `/voice/crew/<id>`: a group) offering the protocols `sh1, <Supabase access token>`.
 * The database says whether the person belongs to that room and which match is played; the games server says over a private binding (`TalkRules`) who may
 * talk to whom in the games where that matters. Then this server connects the phones with Cloudflare's SFU, each only with the voices it may hear. The
 * sound itself never passes through here.
 */
import { WorkerEntrypoint } from 'cloudflare:workers';

import { PING, PONG, RELAY_SUBPROTOCOL, CLOSE_NOT_MEMBER, CLOSE_STALE, CLOSE_TOKEN_EXPIRED, CLOSE_TOO_FAST, isUuid, readPair, tokenFromProtocols, userIdOfToken, isToken } from '../../../src/core/relay/wire.ts';
import { readTalkWord, type TalkWord } from '../../../src/features/voice/talk/ears.ts';
import { Hall, type Access, type SavedHall } from '../../../src/features/voice/talk/hall.ts';
import { CLOSE_ELSEWHERE, INSTANCE, MAX_VOICE_FRAME, readPhoneWord, readVoicePath, type VoiceIce, type VoiceWord } from '../../../src/features/voice/talk/wire.ts';
import { take, type Buckets } from '../../rooms/src/limits.ts';

import { cloudflareSfu, turnServers } from './sfu.ts';

export interface Env {
  HALLS: DurableObjectNamespace;
  /** Connections a minute from one address. */
  DOOR: RateLimit;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SFU_APP?: string;
  SFU_SECRET?: string;
  TURN_KEY?: string;
  TURN_SECRET?: string;
  /** Tests on this machine only: another address of the SFU. */
  SFU_URL?: string;
  /** Set by the deploy: the fingerprint of the code. */
  BUILD?: string;
}

/** Words a phone may send: a handful when it comes or its connection is made, then nothing for minutes. */
const RATE_PER_SECOND = 4;
const BURST = 40;
/** Publishing makes the SFU work. */
const PUB_PER_SECOND = 0.2;
const PUB_BURST = 6;
const ASK_PER_SECOND = 0.5;
const ASK_BURST = 8;
/** A line that has not pinged for this long is gone (the app pings every 10 s). */
const STALE_MS = 35_000;
const SWEEP_MS = 30_000;
/** How long the database's word is believed; phones say at once when their room changes. */
const RECHECK_MS = 3 * 60_000;
const CHECKS_PER_SWEEP = 10;
/** Whoever was confirmed this short a time ago is not doubted because an older answer does not name them. */
const ASIDE_MS = 3000;
const TURN_TTL_S = 12 * 3600;
/** Without anybody here the rules of the running match are kept, in case somebody comes. */
const KEEP_MS = 60 * 60_000;

type Said = { access: Access; here: string[] } | 'no' | 'expired' | 'unknown';

/** The database, asked with the person's own token (`voice_access`). */
async function askDatabase(env: Env, token: string, topic: string): Promise<Said> {
  try {
    const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/voice_access`, {
      method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ topic }), signal: AbortSignal.timeout(6000),
    });
    if (r.status === 401) return 'expired';
    if (!r.ok) return 'unknown';
    const a = (await r.json()) as (Partial<Access> & { ok?: boolean; here?: string[] }) | null;
    if (a?.ok !== true) return 'no';
    return { access: { stage: a.stage === 'playing' || a.stage === 'over' ? a.stage : 'lobby', session: a.session ?? null, judged: a.judged === true, role: a.role === 'spectator' ? 'spectator' : 'player', say: a.say === true, blocked: (a.blocked ?? []).filter((u) => isUuid(u)), talkers: Array.isArray(a.talkers) ? a.talkers.filter((u) => isUuid(u)) : null }, here: a.here ?? [] };
  } catch {
    return 'unknown';
  }
}

const ready = (env: Env): boolean => !!env.SFU_APP && !!env.SFU_SECRET;
/** `topic`: `game:<id>`, `room:<id>` or `crew:<id>`, as the database knows it. */
const hallOf = (env: Env, topic: string) => env.HALLS.get(env.HALLS.idFromName(topic));

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response(`ok ${env.BUILD ?? 'dev'}`);
    if (url.pathname === '/status') return Response.json({ name: 'voice', ready: ready(env), turn: !!env.TURN_KEY && !!env.TURN_SECRET }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    const path = readVoicePath(url.pathname);
    if (!path) return new Response('not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('expected websocket', { status: 426 });
    if (!ready(env)) return new Response('voice is not connected', { status: 503 });
    const room = `${path.kind}:${path.id}`;
    const k = url.searchParams.get('k') ?? '';
    const token = tokenFromProtocols(request.headers.get('Sec-WebSocket-Protocol'));
    const user = token && userIdOfToken(token);
    if (!token || !user || !INSTANCE.test(k)) return new Response('unauthorized', { status: 401 });
    if (!(await env.DOOR.limit({ key: request.headers.get('CF-Connecting-IP') ?? user })).success) return new Response('too many', { status: 429 });
    // The user id is only believed because Supabase accepts the same token here.
    const said = await askDatabase(env, token, room);
    if (said === 'no') return new Response('forbidden', { status: 403 });
    if (said === 'expired') return new Response('unauthorized', { status: 401 });
    if (said === 'unknown') return new Response('try again', { status: 503 });
    // Only this Worker can reach the objects, so they trust these headers.
    return hallOf(env, room).fetch('https://voice/join', { headers: { Upgrade: 'websocket', 'x-user': user, 'x-room': room, 'x-k': k, 'x-token': token, 'x-access': JSON.stringify(said.access) } });
  },
};

/** For the games server alone (a service binding, no address): who may talk in a match. */
export class TalkRules extends WorkerEntrypoint<Env> {
  async tell(raw: unknown): Promise<boolean> {
    const word = readTalkWord(raw);
    if (!word || !ready(this.env)) return false;
    const r = await hallOf(this.env, `game:${word.room}`).fetch('https://voice/rule', { method: 'POST', body: JSON.stringify(word) });
    return r.ok;
  }
}

interface Meta { u: string; k: string; /** The topic. */ room: string; /** Joined at, last confirmed by the database. */ j: number; c: number }

export class VoiceHall implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private hall!: Hall;
  private readonly buckets: Buckets = new Map();
  private readonly pubs: Buckets = new Map();
  private readonly asks: Buckets = new Map();
  private saving = false;
  private written = '';
  private alarmAt: number | null = null;
  private turn: { ice: VoiceIce[]; until: number } | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    void ctx.blockConcurrencyWhile(async () => {
      const saved = (await ctx.storage.get<SavedHall>('hall')) ?? null;
      this.turn = (await ctx.storage.get<{ ice: VoiceIce[]; until: number }>('turn')) ?? null;
      this.alarmAt = await ctx.storage.getAlarm();
      this.written = JSON.stringify(saved);
      this.hall = new Hall({
        sfu: cloudflareSfu({ app: env.SFU_APP ?? '', secret: env.SFU_SECRET ?? '', url: env.SFU_URL }),
        ice: () => this.ice(), send: (u, w) => this.send(u, w), now: () => Date.now(), changed: () => this.changed(), saved,
        log: (what, e) => console.error('voice', what, String(e)),
      });
      const here = new Set(this.lines().map((l) => l.meta.u));
      for (const m of saved?.members ?? []) if (!here.has(m.u)) this.hall.gone(m.u, m.k);
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method === 'POST') {
      this.hall.hearRule((await request.json()) as TalkWord);
      return new Response(null, { status: 204 });
    }
    const h = request.headers;
    const [u, k, room] = [h.get('x-user')!, h.get('x-k')!, h.get('x-room')!];
    const others = this.lines().filter((l) => l.meta.u === u);
    if (this.hall.join(u, k, JSON.parse(h.get('x-access')!) as Access) === 'full') return new Response('voice full', { status: 503 });
    const pair = new WebSocketPair();
    const now = Date.now();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ u, k, room, j: now, c: now } satisfies Meta);
    // The same start of the app comes back over a new line; another phone of the same person takes over.
    for (const o of others) o.ws.close(CLOSE_ELSEWHERE, 'elsewhere');
    await this.ctx.storage.put(`t:${u}`, h.get('x-token')!);
    this.changed();
    return new Response(null, { status: 101, webSocket: pair[0], headers: { 'Sec-WebSocket-Protocol': RELAY_SUBPROTOCOL } });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const meta = ws.deserializeAttachment() as Meta | null;
    if (!meta || typeof message !== 'string' || message.length > MAX_VOICE_FRAME) return;
    if (!take(this.buckets, meta.u, RATE_PER_SECOND, BURST)) return ws.close(CLOSE_TOO_FAST, 'too fast');
    const pair = readPair(message);
    if (!pair) return;
    if (pair[0] === 'a') return this.token(ws, meta, pair[1]);
    const word = readPhoneWord(pair[0], pair[1]);
    if (!word) return;
    if (word.k === 'look') return this.look(ws, meta);
    if (word.k === 'pub' && !take(this.pubs, meta.u, PUB_PER_SECOND, PUB_BURST)) return this.send(meta.u, ['no', { what: 'pub', n: word.v.n }]);
    await this.hall.hear(meta.u, word);
  }

  webSocketClose(ws: WebSocket): void { this.left(ws); }
  webSocketError(ws: WebSocket): void { this.left(ws); }

  async alarm(): Promise<void> {
    this.alarmAt = null;
    const now = Date.now();
    for (const l of this.lines()) {
      const last = Math.max(l.meta.j, this.ctx.getWebSocketAutoResponseTimestamp(l.ws)?.getTime() ?? 0);
      if (now - last > STALE_MS) { this.left(l.ws); l.ws.close(CLOSE_STALE, 'silent'); }
    }
    this.hall.tick();
    const due = this.lines().filter((l) => now - l.meta.c >= RECHECK_MS).sort((a, b) => a.meta.c - b.meta.c).slice(0, CHECKS_PER_SWEEP);
    for (const l of due) await this.ask(l.ws, l.meta);
    if (this.lines().length === 0 && this.hall.size === 0) {
      // The rules of a running match stay for a while, everything else goes.
      const empty = (await this.ctx.storage.get<number>('empty')) ?? now;
      if (now - empty >= KEEP_MS || !this.hall.save().rule?.talk) return this.ctx.storage.deleteAll();
      await this.ctx.storage.put('empty', empty);
      return this.wind(now + KEEP_MS);
    }
    await this.ctx.storage.delete('empty');
    this.changed();
  }

  // ------------------------------------------------------------------ inside
  private lines(): { ws: WebSocket; meta: Meta }[] {
    return this.ctx.getWebSockets().flatMap((ws) => { const meta = ws.deserializeAttachment() as Meta | null; return meta && ws.readyState === WebSocket.READY_STATE_OPEN ? [{ ws, meta }] : []; });
  }

  private send(u: string, word: VoiceWord): void {
    const l = this.lines().filter((x) => x.meta.u === u).sort((a, b) => b.meta.j - a.meta.j)[0];
    try { l?.ws.send(JSON.stringify(word)); } catch { /* closing: its close handler cleans up */ }
  }

  private left(ws: WebSocket): void {
    const meta = ws.deserializeAttachment() as Meta | null;
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    // Its place may already belong to a newer line.
    if (meta && !this.lines().some((l) => l.meta.u === meta.u && l.ws !== ws)) this.hall.gone(meta.u, meta.k);
    this.changed();
  }

  /** A fresh login; it replaces the kept one only if it is the same person's. */
  private async token(ws: WebSocket, meta: Meta, raw: unknown): Promise<void> {
    if (!isToken(raw) || userIdOfToken(raw) !== meta.u || !take(this.asks, meta.u, ASK_PER_SECOND, ASK_BURST)) return;
    await this.ask(ws, meta, raw);
  }

  private async look(ws: WebSocket, meta: Meta): Promise<void> {
    if (take(this.asks, meta.u, ASK_PER_SECOND, ASK_BURST)) await this.ask(ws, meta);
  }

  private async ask(ws: WebSocket, meta: Meta, fresh?: string): Promise<void> {
    const token = fresh ?? (await this.ctx.storage.get<string>(`t:${meta.u}`));
    if (!token) return;
    const said = await askDatabase(this.env, token, meta.room);
    // Not reachable: everybody stays as they are and is asked about again.
    if (said === 'unknown' || (said === 'expired' && fresh)) return;
    if (said === 'expired') return ws.close(CLOSE_TOKEN_EXPIRED, 'token expired');
    if (said === 'no') {
      this.hall.remove(meta.u);
      await this.ctx.storage.delete(`t:${meta.u}`);
      return ws.close(CLOSE_NOT_MEMBER, 'not a member');
    }
    if (fresh) await this.ctx.storage.put(`t:${meta.u}`, fresh);
    if (ws.readyState === WebSocket.READY_STATE_OPEN) ws.serializeAttachment({ ...meta, c: Date.now() } satisfies Meta);
    this.hall.access(meta.u, said.access);
    // Somebody left or was thrown out: their own login decides, not this one's word.
    for (const l of this.lines()) {
      if (said.here.includes(l.meta.u)) continue;
      if (Date.now() - l.meta.c > ASIDE_MS) { await this.look(l.ws, l.meta); continue; }
      // Too fresh to be doubted by this answer: asked about in a moment.
      l.ws.serializeAttachment({ ...l.meta, c: 0 } satisfies Meta);
      this.wind(Date.now() + ASIDE_MS);
    }
  }

  /** One password for the whole room, renewed at half its life. */
  private async ice(): Promise<VoiceIce[]> {
    const { TURN_KEY, TURN_SECRET, SFU_URL } = this.env;
    if (!TURN_KEY || !TURN_SECRET) return SFU_URL ? [] : [{ urls: 'stun:stun.cloudflare.com:3478' }];
    if (!this.turn || Date.now() > this.turn.until) {
      this.turn = { ice: await turnServers(TURN_KEY, TURN_SECRET, TURN_TTL_S, SFU_URL), until: Date.now() + (TURN_TTL_S * 1000) / 2 };
      await this.ctx.storage.put('turn', this.turn);
    }
    return this.turn.ice;
  }

  /** Writes once after everything that happened in this turn. */
  private changed(): void {
    if (this.saving) return;
    this.saving = true;
    queueMicrotask(() => {
      this.saving = false;
      const text = JSON.stringify(this.hall.save());
      if (text !== this.written) { this.written = text; void this.ctx.storage.put('hall', JSON.parse(text)); }
      const next = this.hall.next();
      const sweep = Date.now() + SWEEP_MS;
      this.wind(next === null ? sweep : Math.min(next, sweep));
    });
  }

  /** The object's one clock: moved only to an earlier time. */
  private wind(at: number): void {
    const t = Math.max(at, Date.now() + 20);
    if (this.alarmAt !== null && this.alarmAt <= t && this.alarmAt > Date.now()) return;
    this.alarmAt = t;
    void this.ctx.storage.setAlarm(t);
  }
}
