import { Hub } from '../../nightfall/src/hub.ts';
import type { MapId } from '../../../src/features/games/games/nightfall/engine/map.ts';
import { MAPS } from '../../../src/features/games/games/nightfall/engine/map.ts';
import { bestRoom, chooseMap, isRoomCode, roomCode, type OpenRoom } from '../../../src/features/games/games/nightfall/engine/matchmaker.ts';
import { TICK_HZ } from '../../../src/features/games/games/nightfall/engine/movement.ts';
import { getNav } from '../../../src/features/games/games/nightfall/engine/nav.ts';
import type { ClientMsg, ErrCode, ServerMsg } from '../../../src/features/games/games/nightfall/engine/protocol.ts';
import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION, parseClientMsg } from '../../../src/features/games/games/nightfall/engine/protocol.ts';
import type { NightfallRoom, RoomOptions } from '../../../src/features/games/games/nightfall/engine/room.ts';

import type { Env } from './env.ts';
import { Clock, accept, type Line } from './line.ts';
import { userOf } from './supabase.ts';

/**
 * NIGHTFALL on Cloudflare (docs/NIGHTFALL-SERVER.md): every room is an object of its own, reached by its code (`/ws?room=CODE`). A phone that has no
 * code yet says hello and what it wants at the door (`/ws`); the lobby picks or opens a room, and the door sends it there (`go`).
 */
type Spec = Omit<RoomOptions, 'seed'>;
const PROBE = '{"t":"ping","s":0}';
const PROBE_ANSWER = '{"t":"pong","s":0}';
const PROBE_MS = 8000;
const GONE_MS = 25_000;
const DOOR_MS = 20_000;

// ---------------------------------------------------------------- one room
export class NightfallMatch implements DurableObject {
  private readonly env: Env;
  private readonly lines = new Set<Line>();
  private readonly hub: Hub;
  private readonly clock = new Clock(TICK_HZ, 5, () => this.tick());
  private room: NightfallRoom | null = null;
  private told = '';
  private beats = 0;

  constructor(_ctx: DurableObjectState, env: Env) {
    this.env = env;
    this.hub = new Hub(Math.floor(Math.random() * 0x7fffffff), (token) => userOf(env, token), undefined, true);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/open') {
      const spec = (await request.json()) as Spec;
      if (this.room) return new Response('taken', { status: 409 });
      this.room = this.hub.mm.open(spec);
      this.told = JSON.stringify(stateOf(this.room));
      this.clock.start();
      // The computer players' map of ways takes a moment: made now, not while people are playing.
      if (spec.mapId) getNav(MAPS[spec.mapId]);
      return Response.json(stateOf(this.room));
    }
    if (url.pathname === '/state') return this.room ? Response.json(stateOf(this.room)) : new Response('gone', { status: 404 });
    const { response } = accept((line) => {
      this.lines.add(line);
      const conn = this.hub.open(line);
      return {
        message: (text) => {
          if (text === PROBE_ANSWER || text.length > MAX_MESSAGE_BYTES) return;
          void this.hub.message(conn, text).catch((e: unknown) => console.error('nightfall message', String(e)));
        },
        gone: () => { this.lines.delete(line); this.hub.close(conn); },
      };
    });
    this.clock.start();
    return response;
  }

  private tick(): void {
    this.hub.step();
    this.beats += 1;
    if (this.beats % TICK_HZ !== 0) return;
    for (const l of [...this.lines]) {
      if (l.silent() > GONE_MS) l.close(4008, 'silent');
      else if (l.silent() > PROBE_MS) l.send(PROBE);
    }
    const room = this.room;
    if (room && !this.hub.mm.get(room.code)) {
      this.room = null;
      this.tell({ code: room.code, gone: true });
    } else if (room) {
      const s = stateOf(room);
      const text = JSON.stringify(s);
      if (text !== this.told) { this.told = text; this.tell(s); }
    }
    if (!this.room && this.lines.size === 0) this.clock.stop();
  }

  private tell(body: object): void {
    const lobby = this.env.NIGHTFALL_LOBBY.get(this.env.NIGHTFALL_LOBBY.idFromName('lobby'));
    // A lost message only makes the lobby's picture old; it asks the room itself before it sends somebody there.
    void lobby.fetch('https://lobby/tell', { method: 'POST', body: JSON.stringify(body) }).catch(() => undefined);
  }
}

type Listed = OpenRoom & { code: string };
const stateOf = (r: NightfallRoom): Listed => ({ code: r.code, priv: r.priv, size: r.size, mapId: r.mapId, phase: r.phase, playerCount: r.playerCount, space: r.hasRoom() });

// ---------------------------------------------------------------- who goes where
export type Wish = Extract<ClientMsg, { t: 'quick' | 'create' | 'solo' }> & { maps: MapId[] };
/** Somebody sent to a room is counted there until they arrive. */
const ON_THE_WAY_MS = 8000;

/** The list of public rooms. Private ones are only known by their code. */
export class NightfallLobby implements DurableObject {
  private readonly env: Env;
  private readonly ctx: DurableObjectState;
  private rooms = new Map<string, Listed>();
  private readonly sent = new Map<string, number[]>();

  constructor(ctx: DurableObjectState, env: Env) {
    this.env = env;
    this.ctx = ctx;
    void ctx.blockConcurrencyWhile(async () => { this.rooms = await ctx.storage.list<Listed>().then((l) => new Map(l)); });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/tell') {
      const s = (await request.json()) as Listed & { gone?: true };
      if (s.gone) await this.forget(s.code);
      else if (!s.priv) await this.keep(s);
      return new Response('ok');
    }
    if (url.pathname === '/stats') return Response.json({ public: this.rooms.size });
    const w = (await request.json()) as Wish;
    // One at a time: two people who come together land in the same room.
    const code = await this.ctx.blockConcurrencyWhile(() => this.find(w));
    return Response.json({ code });
  }

  private async find(w: Wish): Promise<string> {
    if (w.t === 'quick') {
      for (let i = 0; i < 5; i += 1) {
        const now = Date.now();
        const all = [...this.rooms.values()].map((r) => {
          const coming = (this.sent.get(r.code) ?? []).filter((at) => now - at < ON_THE_WAY_MS).length;
          return { ...r, playerCount: r.playerCount + coming, space: r.space && r.playerCount + coming < r.size * 2 };
        });
        const best = bestRoom(all, w.size, w.map, w.maps);
        if (!best) break;
        // It may have closed without a word.
        const real = await this.at(best.code).fetch('https://room/state').then((r) => (r.ok ? (r.json() as Promise<Listed>) : null), () => null);
        if (real) await this.keep(real); else await this.forget(best.code);
        if (!real?.space || real.phase !== best.phase) continue;
        this.sent.set(best.code, [...(this.sent.get(best.code) ?? []).filter((at) => now - at < ON_THE_WAY_MS), now]);
        return best.code;
      }
    }
    const mapId = chooseMap(w.map, w.maps, Math.random);
    const base = { size: w.size, mapId };
    for (;;) {
      const code = roomCode(() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32);
      const spec: Spec = w.t === 'solo' ? { ...base, code, priv: true, mode: w.mode, level: w.level } : { ...base, code, priv: w.t === 'create' };
      const r = await this.at(code).fetch('https://room/open', { method: 'POST', body: JSON.stringify(spec) });
      if (!r.ok) continue;
      if (w.t === 'quick') { await this.keep((await r.json()) as Listed); this.sent.set(code, [Date.now()]); }
      return code;
    }
  }

  private at(code: string): DurableObjectStub {
    return this.env.NIGHTFALL.get(this.env.NIGHTFALL.idFromName(code));
  }

  private async keep(s: Listed): Promise<void> {
    // Whoever has arrived is no longer on the way.
    const arrived = s.playerCount - (this.rooms.get(s.code)?.playerCount ?? 0);
    if (arrived > 0) this.sent.set(s.code, (this.sent.get(s.code) ?? []).slice(arrived));
    this.rooms.set(s.code, s);
    await this.ctx.storage.put(s.code, s);
  }

  private async forget(code: string): Promise<void> {
    this.sent.delete(code);
    if (this.rooms.delete(code)) await this.ctx.storage.delete(code);
  }
}

// ---------------------------------------------------------------- the door
/** `/ws`: with a code straight into the room, without one a short talk that ends with `go`. */
export function nightfallDoor(request: Request, env: Env, room: string | null): Promise<Response> | Response {
  if (room !== null) {
    if (!isRoomCode(room)) return new Response('not found', { status: 404 });
    return env.NIGHTFALL.get(env.NIGHTFALL.idFromName(room)).fetch('https://room/join', { headers: { Upgrade: 'websocket' } });
  }
  let maps: MapId[] | null = null;
  let asked = false;
  const { response, line } = accept((l) => {
    const say = (m: ServerMsg) => l.send(JSON.stringify(m));
    const refuse = (code: ErrCode) => { say({ t: 'err', code }); l.close(1008, code); };
    return {
      gone: () => undefined,
      message: (text) => {
        const m = text.length <= MAX_MESSAGE_BYTES ? parseClientMsg(text) : null;
        if (!m || asked) return;
        if (m.t === 'hello') {
          if (m.v !== PROTOCOL_VERSION) return refuse('version');
          maps = m.maps;
          return say({ t: 'welcome', v: PROTOCOL_VERSION, id: 0, rejoin: crypto.randomUUID().replaceAll('-', ''), verified: false });
        }
        if (!maps || (m.t !== 'quick' && m.t !== 'create' && m.t !== 'solo' && m.t !== 'join')) return;
        asked = true;
        const go = (code: string) => { say({ t: 'go', code }); l.close(1000, 'go'); };
        if (m.t === 'join') return isRoomCode(m.code) ? go(m.code) : refuse('not_found');
        const wish: Wish = { ...m, maps };
        env.NIGHTFALL_LOBBY.get(env.NIGHTFALL_LOBBY.idFromName('lobby'))
          .fetch('https://lobby/find', { method: 'POST', body: JSON.stringify(wish) })
          .then((r) => r.json() as Promise<{ code: string }>)
          .then((r) => go(r.code), () => l.close(1013, 'busy'));
      },
    };
  });
  setTimeout(() => line.close(4002, 'idle'), DOOR_MS);
  return response;
}

