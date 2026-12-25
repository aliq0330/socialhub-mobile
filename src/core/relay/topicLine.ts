import { CLOSE_EXTRA_SESSION, CLOSE_NOT_MEMBER, PING, PONG, RELAY_SUBPROTOCOL, readPair } from './wire.ts';

/** The part of `WebSocket` a line uses (React Native, the browser and Node all have it). */
export interface LineSocket {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number): void;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onclose: ((e: { code?: number }) => void) | null;
}

export interface TopicLineOptions {
  /** Address of the relay, e.g. `wss://socialhub-rooms.example.workers.dev`. */
  url: string;
  topic: string;
  /** Another address than `/topic/<topic>` (the voice server). */
  path?: () => string;
  getAccessToken: () => Promise<string | null>;
  onPacket: (raw: unknown) => void;
  /** Every frame with its kind, for a server that says more than packets. */
  onFrame?: (kind: string, value: unknown) => void;
  /** The line is open and the relay said yes. */
  onOpen?: () => void;
  /** The line was lost, or an attempt failed. It keeps trying by itself. */
  onLost?: (code?: number) => void;
  /** Packets kept while the line is not open yet (a drawing); 0 = they are dropped, because an old one is worthless (a racing car). */
  hold?: number;
  createSocket?: (url: string, protocols: string[]) => LineSocket;
  now?: () => number;
  random?: () => number;
}

const OPEN = 1;
const TICK_MS = 2000;
const PING_MS = 10_000;
const JOIN_TIMEOUT_MS = 10_000;
/** No frame and no pong for this long = the line is dead (also the first thing noticed after the phone slept). */
const SILENT_MS = 25_000;
/** How often the line looks whether the phone has a new access token; only a new one is sent. */
const TOKEN_MS = 60_000;
const FIRST_RETRY_MS = 500;
const LAST_RETRY_MS = 15_000;
/** After this many failures in a row the relay is down, or says no: ask rarely. */
const MANY_FAILURES = 8;
const RARE_RETRY_MS = 60_000;
/** A line that lived this long was a good one: the next retry starts from the beginning. */
const GOOD_MS = 5000;
const HOLD_MS = 5000;

/** One topic of the relay (`topics.ts`): sends, receives, and comes back by itself until `close()`. Losing it never stops a game. */
export class TopicLine<P extends object> {
  private readonly o: TopicLineOptions;
  private readonly now: () => number;
  private ws: LineSocket | null = null;
  private open = false;
  private closed = false;
  private attempts = 0;
  private since = 0;
  private heard = 0;
  private pinged = 0;
  private tokenAt = 0;
  private sentToken = '';
  private held: { text: string; at: number }[] = [];
  private retry: ReturnType<typeof setTimeout> | null = null;
  private readonly beat: ReturnType<typeof setInterval>;

  constructor(options: TopicLineOptions) {
    this.o = options;
    this.now = options.now ?? Date.now;
    this.beat = setInterval(() => this.tick(), TICK_MS);
    void this.connect();
  }

  send(packet: P): void {
    if (this.closed) return;
    const text = JSON.stringify(['x', packet]);
    if (this.open) return this.raw(text);
    const most = this.o.hold ?? 0;
    if (most === 0) return;
    this.held.push({ text, at: this.now() });
    if (this.held.length > most) this.held.shift();
  }

  /** A frame of its own kind, only while the line is open. */
  frame(kind: string, value: unknown): boolean {
    if (!this.open || this.closed) return false;
    this.raw(JSON.stringify([kind, value]));
    return true;
  }

  close(): void {
    this.closed = true;
    clearInterval(this.beat);
    if (this.retry) clearTimeout(this.retry);
    this.held = [];
    this.drop();
  }

  private async token(): Promise<string | null> {
    try {
      return await this.o.getAccessToken();
    } catch {
      return null;
    }
  }

  private async connect(): Promise<void> {
    this.retry = null;
    const token = await this.token();
    if (this.closed || this.ws) return;
    if (!token) return this.again();
    let ws: LineSocket;
    try {
      const create = this.o.createSocket ?? ((url: string, protocols: string[]) => new WebSocket(url, protocols) as unknown as LineSocket);
      ws = create(`${this.o.url.replace(/\/+$/, '')}/${this.o.path?.() ?? `topic/${this.o.topic}`}`, [RELAY_SUBPROTOCOL, token]);
    } catch {
      return this.again();
    }
    this.ws = ws;
    this.sentToken = token;
    this.since = this.heard = this.pinged = this.tokenAt = this.now();
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.open = true;
      this.since = this.heard = this.now();
      const fresh = this.held.filter((h) => this.now() - h.at <= HOLD_MS);
      this.held = [];
      for (const h of fresh) this.raw(h.text);
      this.o.onOpen?.();
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws || typeof e.data !== 'string') return;
      this.heard = this.now();
      if (e.data === PONG) return;
      const pair = readPair(e.data);
      if (pair) this.o.onFrame?.(pair[0], pair[1]);
      if (pair?.[0] === 'x') this.o.onPacket(pair[1]);
    };
    ws.onerror = () => this.lost(ws);
    ws.onclose = (e) => this.lost(ws, e.code);
  }

  private tick(): void {
    const ws = this.ws;
    if (!ws) return;
    const now = this.now();
    if (ws.readyState > OPEN || (this.open ? now - this.heard > SILENT_MS : now - this.since > JOIN_TIMEOUT_MS)) return this.lost(ws);
    if (!this.open) return;
    if (now - this.pinged >= PING_MS) {
      this.pinged = now;
      this.raw(PING);
    }
    if (now - this.tokenAt >= TOKEN_MS) {
      this.tokenAt = now;
      void this.token().then((fresh) => {
        if (!fresh || fresh === this.sentToken || this.ws !== ws) return;
        this.sentToken = fresh;
        this.raw(JSON.stringify(['a', fresh]));
      });
    }
  }

  private lost(ws: LineSocket, code?: number): void {
    if (this.ws !== ws) return;
    if (code === CLOSE_NOT_MEMBER || code === CLOSE_EXTRA_SESSION) this.attempts = MANY_FAILURES;
    else if (this.open && this.now() - this.since >= GOOD_MS) this.attempts = 0;
    this.drop();
    this.again();
    this.o.onLost?.(code);
  }

  private again(): void {
    if (this.closed || this.retry) return;
    const wait = Math.min(this.attempts >= MANY_FAILURES ? RARE_RETRY_MS : LAST_RETRY_MS, FIRST_RETRY_MS * 2 ** this.attempts) * (0.75 + (this.o.random ?? Math.random)() * 0.5);
    this.attempts = Math.min(this.attempts + 1, 10);
    this.retry = setTimeout(() => void this.connect(), wait);
  }

  private drop(): void {
    const ws = this.ws;
    this.ws = null;
    this.open = false;
    if (!ws) return;
    try {
      ws.close(1000);
    } catch {
      // never connected
    }
  }

  private raw(text: string): void {
    if (this.ws?.readyState !== OPEN) return;
    try {
      this.ws.send(text);
    } catch {
      // the close handler starts a new line
    }
  }
}
