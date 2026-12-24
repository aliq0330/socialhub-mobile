import { connect } from '../../okey/src/connect.ts';
import { RoomManager, type Bank, type ChipRefusal, type FinishedGame, type MoveRecord, type Persistence, type RoomSnapshot } from '../../../src/features/okey/room/manager.ts';
import { MAX_MESSAGE_BYTES, PROTOCOL_VERSION } from '../../../src/features/okey/room/protocol.ts';
import { roomCode } from '../../../src/features/games/games/nightfall/engine/matchmaker.ts';

import type { Env } from './env.ts';
import { accept, type Line } from './line.ts';

/** While there is a table, the object looks after itself this often: also what wakes it again should it ever stop. */
const LOOK_MS = 30_000;
const GONE_MS = 30_000;
const FLUSH_MS = 1500;
const EVENTS_AT_ONCE = 400;

const uniform = () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

/**
 * All Okey tables (docs/OKEY.md): one object, because the list of tables, quick play and "one table per person" belong together, and a table only
 * has a move every few seconds. Running tables are stored here and come back after a restart. Chips and results go through the Edge Function
 * `okey-bank`; a result that could not be written waits here and is tried again.
 */
export class Okey implements DurableObject, Persistence, Bank {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private readonly lines = new Set<Line>();
  private readonly mgr: RoomManager;
  private readonly moves = new Map<string, MoveRecord[]>();
  private readonly dirty = new Map<string, RoomSnapshot>();
  private writing: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    const chips = !!env.OKEY_BANK_SECRET;
    this.mgr = new RoomManager(
      {
        now: () => Date.now(),
        after: (ms, fn) => { const t = setTimeout(fn, ms); return { cancel: () => clearTimeout(t) }; },
        rng: uniform,
        newId: () => crypto.randomUUID(),
        newCode: () => roomCode(uniform),
      },
      env.OKEY_FAST === '1' ? { turnMs: 8000, graceOfflineMs: 3000, graceAwayMs: 8000, lobbyGraceMs: 3000, handPauseMs: 1500, startCountdownMs: 800, emptyRoomMs: 8000, finishedLingerMs: 5000, botThinkMs: () => 250 } : {},
      this,
      chips ? this : null,
    );
    void ctx.blockConcurrencyWhile(async () => {
      const kept = await ctx.storage.list<{ snap: RoomSnapshot; moves: MoveRecord[] }>({ prefix: 't:' });
      for (const { snap, moves } of kept.values()) this.moves.set(snap.id, moves);
      this.mgr.restore([...kept.values()].map((k) => k.snap));
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname === '/status') return Response.json({ name: 'okey', protocol: PROTOCOL_VERSION, auth: true, persistence: true, chips: !!this.env.OKEY_BANK_SECRET, ...this.mgr.stats() }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    const login = { url: this.env.SUPABASE_URL, anon: this.env.SUPABASE_ANON_KEY, guests: this.env.OKEY_ALLOW_GUESTS === '1' && !this.env.OKEY_BANK_SECRET };
    const { response } = accept((line) => {
      this.lines.add(line);
      let open = true;
      const c = connect(this.mgr, login, { get open() { return open; }, send: (text) => line.send(text), close: (code, reason) => line.close(code, reason) });
      return {
        message: (text) => { if (text.length <= MAX_MESSAGE_BYTES) c.message(text); },
        gone: () => { open = false; this.lines.delete(line); c.gone(); },
      };
    });
    await this.look();
    return response;
  }

  async alarm(): Promise<void> {
    for (const l of [...this.lines]) if (l.silent() > GONE_MS) l.close(4008, 'silent');
    for (const [key, r] of await this.ctx.storage.list<{ game: FinishedGame; moves: MoveRecord[] }>({ prefix: 'r:' })) await this.book(key, r.game, r.moves);
    await this.look();
  }

  /** Sets the next look, as long as there is something to look after. */
  private async look(): Promise<void> {
    const waiting = (await this.ctx.storage.list({ prefix: 'r:', limit: 1 })).size > 0;
    if ((this.lines.size > 0 || this.mgr.stats().rooms > 0 || waiting) && (await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + LOOK_MS);
  }

  // ---------------------------------------------------------------- running tables
  saveRoom(s: RoomSnapshot): void {
    this.dirty.set(s.id, s);
    this.writing ??= setTimeout(() => {
      this.writing = null;
      for (const [id, snap] of this.dirty) void this.ctx.storage.put(`t:${id}`, { snap, moves: this.moves.get(id) ?? [] });
      this.dirty.clear();
      void this.look();
    }, FLUSH_MS);
  }

  deleteRoom(id: string): void {
    this.dirty.delete(id);
    this.moves.delete(id);
    void this.ctx.storage.delete(`t:${id}`);
  }

  move(r: MoveRecord): void {
    const l = this.moves.get(r.roomId);
    if (l) l.push(r); else this.moves.set(r.roomId, [r]);
  }

  // ---------------------------------------------------------------- results
  gameFinished(game: FinishedGame): void {
    if (!this.env.OKEY_BANK_SECRET) return;
    const key = `r:${game.roomId}`;
    const moves = this.moves.get(game.roomId) ?? [];
    // Written down before it is sent: a result decides about chips and must not get lost.
    void this.ctx.storage.put(key, { game, moves }).then(() => this.book(key, game, moves)).then(() => this.look());
  }

  private async book(key: string, g: FinishedGame, moves: MoveRecord[]): Promise<void> {
    try {
      await this.ask('okey_record_game', { p: { id: g.roomId, settings: g.settings, comboKey: g.comboKey, startedAt: g.startedAt, endedAt: g.endedAt, complete: g.complete, seats: g.seats, scores: g.scores, winners: g.winners, hands: g.hands } });
      const rows = moves.map((m, seq) => ({ game_id: g.roomId, seq, hand_no: m.handNo, seat: m.seat, actor: m.actor, action: m.action, at: new Date(m.at).toISOString() }));
      for (let i = 0; i < rows.length; i += EVENTS_AT_ONCE) await this.ask('events', rows.slice(i, i + EVENTS_AT_ONCE));
      await this.ctx.storage.delete(key);
    } catch (e) {
      // Stays written down; the next look tries again. After a day nobody can use it any more (the chips went back after six hours).
      console.error('okey result', g.roomId, String(e));
      if (Date.now() - g.endedAt > 24 * 3600_000) await this.ctx.storage.delete(key);
    }
  }

  // ---------------------------------------------------------------- chips
  private async ask(fn: string, args: unknown): Promise<unknown> {
    const r = await fetch(`${this.env.SUPABASE_URL}/functions/v1/okey-bank`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-okey-secret': this.env.OKEY_BANK_SECRET ?? '' },
      body: JSON.stringify({ fn, args }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`${fn}: ${r.status} ${(await r.text()).slice(0, 120)}`);
    return r.json();
  }

  async refusal(userId: string, stake: number): Promise<ChipRefusal | null> {
    const why = await this.ask('okey_chips_refusal', { uid: userId, entry: stake });
    return why === 'chips_short' || why === 'chips_level' ? why : why === null ? null : 'chips_table';
  }

  async hold(gameId: string, players: string[], stake: number): Promise<{ ok: true } | { ok: false; short: string[] }> {
    const r = (await this.ask('okey_chips_hold', { match: gameId, players, entry: stake })) as { ok?: unknown; short?: unknown } | null;
    if (r?.ok === true) return { ok: true };
    return { ok: false, short: Array.isArray(r?.short) ? r.short.filter((x): x is string => typeof x === 'string') : [] };
  }

  /** Tried a few times; when even that fails the database gives the entries back by itself (`_chips_recover`). */
  refund(gameId: string): void {
    void (async () => {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try { await this.ask('okey_chips_refund', { match: gameId }); return; } catch { await new Promise((done) => setTimeout(done, 1000 * 2 ** attempt)); }
      }
      console.error('okey chips not refunded', gameId);
    })();
  }
}
