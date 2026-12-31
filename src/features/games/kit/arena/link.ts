import { GAMES_URL } from '../../../../core/relay/addresses.ts';
import { RELAY_SUBPROTOCOL } from '../../../../core/relay/wire.ts';
import type { ArenaResult, Input } from './types.ts';

/**
 * The phone's line to the arena server (docs/ARENA.md): joins with the login and the room, sends my inputs, keeps the predicted match, and comes
 * back by itself when the line breaks. No React and nothing of the phone in here: `node --test` plays real matches with it.
 */
export type LinkStatus = 'connect' | 'wait' | 'gone' | 'play' | 'over' | 'closed';

/** What shows the match between two of the server's pictures (`predict.ts`, `party.ts`). */
export interface LineRunner<S> {
  advance(dt: number, mine: Input): void;
  correct(state: S, ack: number): void;
  send(): { from: number; list: Input[] };
  readonly unsent: number;
}

export interface LinkOptions<S, R extends LineRunner<S>> {
  url: string;
  /** The first picture came (also after a broken line). */
  make(start: S, seat: number): R;
  room: string;
  /** How my figure looks, for the others: `a-z0-9_,`, 60 characters. */
  look: string;
  token(): Promise<string | null>;
  /** Something other than a position changed. */
  changed(): void;
  socket?: (url: string, protocols: string[]) => WebSocket;
}

export const ARENA_URL = `${GAMES_URL}/arena`;
const PAUSES = [500, 1200, 2500, 4000];
const PING_MS = 3000;
/** Without a word for this long the line counts as broken. */
const SILENCE_MS = 9000;

/** Lines that are open now, by room. */
const OPEN = new Map<string, () => void>();
/** The player leaves the match for good: the arena is told at once, so that nobody waits for them. */
export const sayBye = (room: string): void => OPEN.get(room)?.();

export class ArenaLink<S, R extends LineRunner<S>> {
  status: LinkStatus = 'connect';
  /** Milliseconds the server still waits (`wait`, `gone`), counted from `at`. */
  wait: { ms: number; at: number } | null = null;
  looks: string[] = [];
  runner: R | null = null;
  result: ArenaResult | null = null;
  /** Why it was refused for good. */
  error: string | null = null;
  ping = 0;
  tries = 0;
  private ws: WebSocket | null = null;
  private seat = -1;
  private greeted = false;
  private fresh = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private beat: ReturnType<typeof setInterval> | null = null;
  private heardAt = 0;
  private readonly o: LinkOptions<S, R>;

  constructor(o: LinkOptions<S, R>) {
    this.o = o;
    OPEN.set(o.room, this.bye);
    void this.connect();
  }

  private readonly bye = (): void => { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'bye' })); };

  private async connect(): Promise<void> {
    this.timer = null;
    this.greeted = false;
    const token = await this.o.token().catch(() => null);
    if (this.status === 'closed') return;
    if (!token) return this.again();
    let ws: WebSocket;
    try {
      ws = (this.o.socket ?? ((u, p) => new WebSocket(u, p)))(`${this.o.url}?room=${this.o.room}`, [RELAY_SUBPROTOCOL, token]);
    } catch {
      return this.again();
    }
    this.ws = ws;
    this.heardAt = Date.now();
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'join', room: this.o.room, token, look: this.o.look }));
      this.beat = setInterval(() => {
        if (Date.now() - this.heardAt > SILENCE_MS) { ws.close(); return; }
        if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', at: Date.now() }));
      }, PING_MS);
    };
    ws.onmessage = (e: MessageEvent) => { if (this.ws === ws && typeof e.data === 'string') this.read(e.data); };
    ws.onclose = () => { if (this.ws === ws) this.dropped(); };
    ws.onerror = () => {};
  }

  private dropped(): void {
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.ws = null;
    if (this.status === 'closed' || this.status === 'over' || this.error) return;
    this.again();
  }

  private again(): void {
    this.status = 'connect';
    this.wait = null;
    this.o.changed();
    this.timer = setTimeout(() => void this.connect(), PAUSES[Math.min(this.tries, PAUSES.length - 1)]);
    this.tries += 1;
  }

  private read(text: string): void {
    this.heardAt = Date.now();
    let m: { t?: string; seat?: number; looks?: string[]; ms?: number; why?: string; a?: number; s?: S; result?: ArenaResult; code?: string; at?: number };
    try {
      m = JSON.parse(text) as typeof m;
    } catch {
      return;
    }
    if (m.t === 's' && m.s) {
      if (!this.greeted) return;
      if (this.fresh || !this.runner) { this.runner = this.o.make(m.s, this.seat); this.fresh = false; this.o.changed(); }
      else this.runner.correct(m.s, m.a ?? 0);
      return;
    }
    if (m.t === 'pong') { const p = Date.now() - (m.at ?? 0); this.ping = this.ping === 0 ? p : Math.round(this.ping * 0.7 + p * 0.3); return; }
    if (m.t === 'hello') { this.greeted = true; this.fresh = true; this.seat = m.seat ?? -1; this.looks = m.looks ?? this.looks; this.tries = 0; this.status = 'wait'; }
    else if (m.t === 'looks') this.looks = m.looks ?? this.looks;
    else if (m.t === 'wait') { this.status = m.why === 'gone' ? 'gone' : 'wait'; this.wait = { ms: m.ms ?? 0, at: Date.now() }; }
    else if (m.t === 'go') { this.status = 'play'; this.wait = null; }
    else if (m.t === 'over' && m.result && m.s) {
      if (this.runner) this.runner.correct(m.s, Number.MAX_SAFE_INTEGER); else this.runner = this.o.make(m.s, this.seat);
      this.result = m.result;
      this.status = 'over';
      this.ws?.close();
    } else if (m.t === 'error') {
      // A login that just ran out, or a server that is full, may work in a moment; the rest will not.
      if (m.code !== 'not_found' && m.code !== 'server_busy' && m.code !== 'rate_limited') this.error = m.code ?? 'server_error';
    } else return;
    this.o.changed();
  }

  /** Call once per picture. */
  advance(dt: number, mine: Input): void {
    const r = this.runner;
    if (!r || this.status !== 'play') return;
    r.advance(dt, mine);
    if (r.unsent >= 2 && this.ws?.readyState === 1) { const { from, list } = r.send(); this.ws.send(JSON.stringify({ t: 'i', q: from, l: list })); }
  }

  close(): void {
    if (OPEN.get(this.o.room) === this.bye) OPEN.delete(this.o.room);
    this.status = 'closed';
    if (this.timer) clearTimeout(this.timer);
    if (this.beat) clearInterval(this.beat);
    this.ws?.close();
    this.ws = null;
  }
}
