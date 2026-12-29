import type { Bank, ChipRefusal, FinishedGame, MoveRecord, Persistence, RoomSnapshot } from '../../../src/features/games/games/okey/room/manager.ts';

/**
 * Stores running tables and finished games in Supabase through its REST API with the SERVICE ROLE key. That key is a secret: it
 * exists only as an environment variable of the server process (Render dashboard), never in the repository. Without it the server
 * still plays, but nothing survives a restart and no result is recorded; /status says so (`persistence: false`).
 * Tables: supabase/migrations/20261221000000_okey.sql. A table snapshot holds every hand, so it is only ever written by this process.
 */
export interface Stored { snap: RoomSnapshot; moves: MoveRecord[] }

export class SupabasePersistence implements Persistence, Bank {
  private readonly url: string;
  private readonly key: string;
  private readonly log: (m: string) => void;
  private moves = new Map<string, MoveRecord[]>();
  private snaps = new Map<string, RoomSnapshot>();
  private dirty = new Set<string>();
  private timer: ReturnType<typeof setInterval>;

  constructor(url: string, serviceKey: string, log: (m: string) => void) {
    this.url = url.replace(/\/$/, '');
    this.key = serviceKey;
    this.log = log;
    this.timer = setInterval(() => { void this.flush(); }, 1500);
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', ...extra };
  }

  private async call(path: string, init: RequestInit): Promise<Response> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try { return await fetch(`${this.url}${path}`, { ...init, signal: ctrl.signal }); } finally { clearTimeout(t); }
  }

  saveRoom(s: RoomSnapshot): void { this.snaps.set(s.id, s); this.dirty.add(s.id); }

  deleteRoom(id: string): void {
    this.snaps.delete(id);
    this.dirty.delete(id);
    void this.call(`/rest/v1/okey_room_snapshots?room_id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: this.headers() }).catch((e: unknown) => this.log(`delete snapshot failed ${String(e)}`));
  }

  move(r: MoveRecord): void {
    const l = this.moves.get(r.roomId);
    if (l) l.push(r); else this.moves.set(r.roomId, [r]);
  }

  /** Writes the tables that changed since the last flush (at most every 1.5 s per process, not per move). */
  async flush(): Promise<void> {
    const ids = [...this.dirty];
    this.dirty.clear();
    for (const id of ids) {
      const snap = this.snaps.get(id);
      if (!snap) continue;
      const state: Stored = { snap, moves: this.moves.get(id) ?? [] };
      try {
        const r = await this.call('/rest/v1/okey_room_snapshots?on_conflict=room_id', {
          method: 'POST', headers: this.headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify({ room_id: id, state, updated_at: new Date().toISOString() }),
        });
        if (!r.ok) { this.log(`snapshot ${id} failed: ${r.status}`); this.dirty.add(id); }
      } catch (e) { this.log(`snapshot ${id} error ${String(e)}`); this.dirty.add(id); }
    }
  }

  async loadAll(): Promise<{ snaps: RoomSnapshot[] }> {
    const r = await this.call('/rest/v1/okey_room_snapshots?select=room_id,state', { headers: this.headers() });
    if (!r.ok) throw new Error(`load snapshots: ${r.status}`);
    const rows = (await r.json()) as { room_id: string; state: Stored }[];
    const snaps: RoomSnapshot[] = [];
    for (const row of rows) {
      if (!row.state || !row.state.snap) continue;
      snaps.push(row.state.snap);
      this.snaps.set(row.room_id, row.state.snap);
      this.moves.set(row.room_id, row.state.moves ?? []);
    }
    return { snaps };
  }

  gameFinished(g: FinishedGame): void {
    const moves = this.moves.get(g.roomId) ?? [];
    this.moves.delete(g.roomId);
    void this.writeResult(g, moves).catch((e: unknown) => this.log(`result ${g.roomId} failed ${String(e)}`));
  }

  // ---------- chips (docs/GAME-CHIPS.md): the balances live in Supabase, `okey_record_game` pays them out ----------

  private async rpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
    const r = await this.call(`/rest/v1/rpc/${fn}`, { method: 'POST', headers: this.headers(), body: JSON.stringify(args) });
    const text = await r.text();
    if (!r.ok) { this.log(`${fn} ${r.status}: ${text.slice(0, 200)}`); throw new Error(`${fn}: ${r.status}`); }
    return text ? JSON.parse(text) : null;
  }

  async refusal(userId: string, stake: number): Promise<ChipRefusal | null> {
    const why = await this.rpc('okey_chips_refusal', { uid: userId, entry: stake });
    return why === 'chips_short' || why === 'chips_level' ? why : why === null ? null : 'chips_table';
  }

  async hold(gameId: string, players: string[], stake: number): Promise<{ ok: true } | { ok: false; short: string[] }> {
    const r = (await this.rpc('okey_chips_hold', { match: gameId, players, entry: stake })) as { ok?: unknown; short?: unknown } | null;
    if (r?.ok === true) return { ok: true };
    return { ok: false, short: Array.isArray(r?.short) ? r.short.filter((x): x is string => typeof x === 'string') : [] };
  }

  /** Tried a few times; when even that fails the database gives the entries back by itself (`_chips_recover`). */
  refund(gameId: string): void {
    void (async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        try { await this.rpc('okey_chips_refund', { match: gameId }); return; } catch { await new Promise((res) => setTimeout(res, 1000 * 2 ** attempt)); }
      }
      this.log(`chips of ${gameId} not refunded`);
    })();
  }

  private async writeResult(g: FinishedGame, moves: MoveRecord[]): Promise<void> {
    const payload = { id: g.roomId, settings: g.settings, comboKey: g.comboKey, startedAt: g.startedAt, endedAt: g.endedAt, complete: g.complete, seats: g.seats, scores: g.scores, winners: g.winners, hands: g.hands };
    let ok = false;
    for (let attempt = 0; attempt < 4 && !ok; attempt++) {
      try {
        const r = await this.call('/rest/v1/rpc/okey_record_game', { method: 'POST', headers: this.headers(), body: JSON.stringify({ p: payload }) });
        ok = r.ok;
        if (!ok) this.log(`okey_record_game ${r.status}: ${(await r.text()).slice(0, 200)}`);
      } catch (e) { this.log(`okey_record_game error ${String(e)}`); }
      if (!ok) await new Promise((res) => setTimeout(res, 1000 * 2 ** attempt));
    }
    if (!ok || moves.length === 0) return;
    const rows = moves.map((m, seq) => ({ game_id: g.roomId, seq, hand_no: m.handNo, seat: m.seat, actor: m.actor, action: m.action, at: new Date(m.at).toISOString() }));
    for (let i = 0; i < rows.length; i += 400) {
      const r = await this.call('/rest/v1/okey_game_events', { method: 'POST', headers: this.headers({ Prefer: 'return=minimal' }), body: JSON.stringify(rows.slice(i, i + 400)) });
      if (!r.ok) { this.log(`events insert ${r.status}`); return; }
    }
  }

  close(): void { clearInterval(this.timer); }
}
