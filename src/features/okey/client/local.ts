import { arrangeAuto, arrangePairs, arrangeStraight, countPairs, countStraight, isRackOf, rackOf } from '../engine/assist.ts';
import type { Rack } from '../engine/assist.ts';
import type { BotLevel } from '../engine/bots.ts';
import { BOT_NAMES, botAction, thinkTime } from '../engine/bots.ts';
import { applyAction, newGame, safeMove, startNextHand } from '../engine/game.ts';
import type { Rng, TileId } from '../engine/tiles.ts';
import type { Action, GameConfig, GameState, Seat } from '../engine/types.ts';
import { TURN_MS } from '../engine/types.ts';
import { viewFor } from '../engine/view.ts';
import type { AssistKind, EmoteId, RoomFilter, RoomInfo, RoomSettings, SeatInfo } from '../room/protocol.ts';
import type { OkeySession, SessionState } from './session.ts';
import { Store, emptyState } from './session.ts';

export interface LocalOptions {
  game: GameConfig;
  /** One level per computer seat (1, 2, 3). Different levels at one table are fine. */
  levels: [BotLevel, BotLevel, BotLevel];
  playerName: string;
  rng: Rng;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
  now?: () => number;
  /** Pause between hands (ms). */
  handPauseMs?: number;
  /** null = no think delay (tests). */
  thinkMs?: ((level: BotLevel, rng: Rng) => number) | null;
  /** Length of the person's turn clock; 0 = no clock. Default one minute, like the server. */
  turnMs?: number;
}

/**
 * A game against three computer players on this phone: the same engine, bots and rules as the server, no network. The person is seat 0.
 * Nothing about it is sent anywhere: results of a local game are not recorded (a score sent by a phone could not be trusted, RULES.md J.9).
 */
export class LocalSession implements OkeySession {
  private store = new Store({ ...emptyState(true), link: 'open' });
  private game: GameState;
  private opts: LocalOptions;
  private timer: unknown = null;
  private clockTimer: unknown = null;
  private clock: { handNo: number; turnNo: number; endsAt: number; reset: boolean } | null = null;
  private endsAt = 0;
  private hand: unknown = null;
  private disposed = false;
  private seq = 0;
  private room: RoomInfo;

  constructor(opts: LocalOptions) {
    this.opts = opts;
    this.game = newGame(opts.game, opts.rng, 0);
    const seats: SeatInfo[] = ([0, 1, 2, 3] as Seat[]).map((s) => ({
      seat: s, userId: null, name: s === 0 ? opts.playerName : (BOT_NAMES[(s * 3) % BOT_NAMES.length] as string), avatar: null, isBot: s !== 0, botLevel: s === 0 ? null : (opts.levels[s - 1] as BotLevel),
      controller: s === 0 ? 'human' : 'bot', presence: 'online', occupied: true,
    }));
    this.room = { id: 'local', code: 'LOCAL', status: 'playing', settings: { game: opts.game, visibility: 'private', botFill: null }, seats, hostSeat: 0, you: 0 };
    this.publish([]);
    this.plan();
  }

  getState(): SessionState { return this.store.get(); }
  subscribe(l: () => void): () => void { return this.store.subscribe(l); }

  private after(fn: () => void, ms: number): unknown { return (this.opts.setTimer ?? ((f: () => void, m: number) => setTimeout(f, m)))(fn, ms); }
  private cancel(h: unknown): void { if (h !== null) (this.opts.clearTimer ?? ((x: unknown) => clearTimeout(x as ReturnType<typeof setTimeout>)))(h); }

  private publish(events: SessionState['events']): void {
    const s = this.store.get();
    const view = viewFor(this.game, 0);
    const prev = s.rack;
    const rack = rackOf(view.hand, prev);
    this.store.set({ phase: 'playing', room: this.room, view, rack, events, eventSeq: s.eventSeq + (events.length ? 1 : 0), turnEndsAt: this.endsAt });
  }

  private now(): number { return (this.opts.now ?? Date.now)(); }

  /** The person's clock: one minute per turn, a fresh minute once they have opened (101). Running out plays the turn for them. */
  private planClock(): void {
    this.cancel(this.clockTimer);
    this.clockTimer = null;
    this.endsAt = 0;
    const g = this.game;
    const len = this.opts.turnMs ?? TURN_MS;
    if (len <= 0 || g.status !== 'playing' || g.hand.turn !== 0) { this.clock = null; return; }
    const hs = g.hand;
    const now = this.now();
    let c = this.clock;
    if (!c || c.handNo !== g.handNo || c.turnNo !== hs.turnNo) {
      c = { handNo: g.handNo, turnNo: hs.turnNo, endsAt: now + len, reset: hs.opened[0] as boolean };
      this.clock = c;
    } else if (!c.reset && hs.opened[0]) { c.reset = true; c.endsAt = now + len; }
    this.endsAt = c.endsAt;
    const mine = c;
    this.clockTimer = this.after(() => {
      this.clockTimer = null;
      if (this.disposed || this.clock !== mine || this.game.status !== 'playing' || this.game.hand.turn !== 0) return;
      for (let step = 0; step < 40 && this.game.status === 'playing' && this.game.hand.turn === 0; step++) {
        let a = botAction(viewFor(this.game, 0), 'medium', this.opts.rng);
        let r = applyAction(this.game, 0, a);
        if (!r.ok) { a = safeMove(this.game, 0); r = applyAction(this.game, 0, a); if (!r.ok) break; }
      }
      this.publish([]);
      this.plan();
    }, Math.max(0, c.endsAt - now));
  }

  private plan(): void {
    this.cancel(this.timer);
    this.timer = null;
    if (this.disposed) return;
    this.planClock();
    this.store.set({ turnEndsAt: this.endsAt });
    const g = this.game;
    if (g.status === 'handOver') {
      this.cancel(this.hand);
      this.hand = this.after(() => this.nextHand(), this.opts.handPauseMs ?? 9000);
      return;
    }
    if (g.status !== 'playing' || g.hand.turn === 0) return;
    const seat = g.hand.turn;
    const level = this.opts.levels[seat - 1] as BotLevel;
    const version = g.version;
    const think = this.opts.thinkMs === null ? 0 : (this.opts.thinkMs ?? thinkTime)(level, this.opts.rng);
    this.timer = this.after(() => {
      this.timer = null;
      if (this.disposed || this.game.version !== version || this.game.hand.turn !== seat) return;
      let action = botAction(viewFor(this.game, seat), level, this.opts.rng);
      let r = applyAction(this.game, seat, action);
      if (!r.ok) {
        action = safeMove(this.game, seat);
        r = applyAction(this.game, seat, action);
      }
      this.publish(r.ok ? r.events : []);
      this.plan();
    }, think);
  }

  move(action: Action): void {
    if (this.disposed) return;
    const r = applyAction(this.game, 0, action);
    if (!r.ok) { const s = this.store.get(); this.store.set({ error: r.error, errorSeq: s.errorSeq + 1 }); return; }
    this.publish(r.events);
    this.plan();
  }

  nextHand(): void {
    if (this.game.status !== 'handOver') return;
    this.cancel(this.hand);
    this.hand = null;
    const ev = startNextHand(this.game, this.opts.rng);
    this.store.set({ rack: null });
    this.publish(ev);
    this.plan();
  }

  setRack(slots: Rack): void {
    const hand = this.game.hand.hands[0] as TileId[];
    if (isRackOf(slots, hand)) this.store.set({ rack: slots.slice() });
  }

  assist(kind: AssistKind): void {
    const cfg = this.opts.game;
    const s = this.store.get();
    if (!cfg.assisted) { this.store.set({ error: 'assist_disabled', errorSeq: s.errorSeq + 1 }); return; }
    const hand = this.game.hand.hands[0] as TileId[];
    const okey = this.game.hand.okey;
    const at = (this.opts.now ?? Date.now)();
    if (kind === 'straight' || kind === 'pairs' || kind === 'auto') {
      const rack = kind === 'straight' ? arrangeStraight(hand, okey) : kind === 'pairs' ? arrangePairs(hand, okey) : arrangeAuto(hand, okey, cfg.mode);
      this.store.set({ rack, assist: { kind, at } });
    } else if (kind === 'countStraight') {
      const c = countStraight(hand, okey, cfg.mode, this.game.hand.limit.points);
      this.store.set({ assist: { kind, points: c.points, groups: c.groups, leftover: c.leftover, limit: c.limit, reachesLimit: c.reachesLimit, finishWith: c.finishWith, at } });
    } else {
      const c = countPairs(hand, okey, cfg.mode, this.game.hand.limit.pairs);
      this.store.set({ assist: { kind, pairs: c.pairs, groups: c.groups, leftover: c.leftover, limit: c.limit, reachesLimit: c.reachesLimit, finishWith: c.finishWith, at } });
    }
  }

  leave(): void { this.dispose(); this.store.set({ phase: 'closed' }); }
  dispose(): void { this.disposed = true; this.cancel(this.timer); this.cancel(this.clockTimer); this.cancel(this.hand); this.timer = null; this.hand = null; }

  // Not applicable to a game on this phone.
  create(_s: RoomSettings): void { void _s; }
  quick(_g: GameConfig): void { void _g; }
  join(_c: string): void { void _c; }
  start(): void { return; }
  sit(_s: Seat): void { void _s; }
  kick(_s: Seat): void { void _s; }
  say(_t: string): void { void _t; }
  emote(_e: EmoteId): void { void _e; this.seq += 1; }
  presence(_p: 'online' | 'away'): void { void _p; }
  listRooms(_f: RoomFilter): void { void _f; }
}
