import { RELAY_SUBPROTOCOL } from '../../../core/relay/wire.ts';
import type { GameAction } from '../engine/types.ts';

import { CLOSE_DONE, TABLE_PING_MS, TABLE_SILENCE_MS, isTableName, type FromTable, type TablePicture } from './wire.ts';

/**
 * The phone's line to the table server (docs/TABLE-SERVER.md): gets every change of the match, sends my moves, and comes back by itself when it breaks.
 * No React and nothing of the phone in here: the tests and tools play real matches with it.
 */
export type TableStatus =
  /** Not there yet, or coming back. */
  | 'connect'
  | 'on'
  /** The referee function judges this match: the way everything went before. */
  | 'off'
  /** The result is written. */
  | 'over'
  | 'closed';

export interface TableLinkOptions {
  url: string;
  room: string;
  token(): Promise<string | null>;
  changed(): void;
  /** Somebody wrote in the room's chat. */
  said?(): void;
  socket?: (url: string, protocols: string[]) => WebSocket;
}

const PAUSES = [300, 1000, 2000, 3000];
const OPEN_MS = 7000;
/** The server cannot be reached for this long: the match goes on through the referee function. Longer once it has worked. */
const GIVE_UP_FIRST_MS = 12_000;
const GIVE_UP_MS = 60_000;
/** A move waits this long for its answer (a broken line comes back in between, and sends it again with the same id). */
const ACT_MS = 12_000;

/** What became of a move: null = accepted, a code = refused, `referee` = not judged here, send it to the referee function. */
export type ActAnswer = { by: 'table'; error: string | null } | { by: 'referee' };
interface Waiting { action: GameAction; done(a: ActAnswer): void; timer: ReturnType<typeof setTimeout> }

export class TableLink {
  status: TableStatus = 'connect';
  picture: TablePicture | null = null;
  private readonly o: TableLinkOptions;
  private ws: WebSocket | null = null;
  private at = '';
  private tries = 0;
  private troubleSince = Date.now();
  private heardAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private beat: ReturnType<typeof setInterval> | null = null;
  private readonly waiting = new Map<string, Waiting>();

  constructor(o: TableLinkOptions) {
    this.o = o;
    void this.connect();
  }

  get room(): string { return this.o.room; }

  private get ended(): boolean { return this.status === 'off' || this.status === 'over' || this.status === 'closed'; }

  private async connect(): Promise<void> {
    this.timer = null;
    const token = await this.o.token().catch(() => null);
    if (this.ended || this.ws) return;
    let ws: WebSocket;
    try {
      if (!token) throw new Error('no session');
      ws = (this.o.socket ?? ((u, p) => new WebSocket(u, p)))(`${this.o.url}?room=${this.o.room}${this.at ? `&at=${this.at}` : ''}`, [RELAY_SUBPROTOCOL, token]);
    } catch {
      return this.again();
    }
    this.ws = ws;
    this.heardAt = Date.now();
    this.beat = setInterval(() => { if (Date.now() - this.heardAt > OPEN_MS) this.drop(ws); }, 1000);
    ws.onopen = () => {
      if (this.ws !== ws) return;
      if (this.beat) clearInterval(this.beat);
      this.beat = setInterval(() => {
        if (Date.now() - this.heardAt > TABLE_SILENCE_MS) return this.drop(ws);
        if (ws.readyState === 1) ws.send('ping');
      }, TABLE_PING_MS);
    };
    ws.onmessage = (e: MessageEvent) => { if (this.ws === ws && typeof e.data === 'string') this.read(e.data); };
    ws.onclose = (e: CloseEvent) => { if (this.ws === ws) this.dropped(e?.code); };
    ws.onerror = () => {};
  }

  /** A line that says nothing any more: do not wait for the phone to notice. */
  private drop(ws: WebSocket): void {
    if (this.ws !== ws) return;
    this.dropped();
    try { ws.close(); } catch { /* already closed */ }
  }

  private dropped(code?: number): void {
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    this.ws = null;
    if (this.ended) return;
    // Closed on purpose without a word that says why (another phone of mine took the place): the old way still works.
    if (code === CLOSE_DONE) return this.finish('off');
    if (this.status === 'on') { this.troubleSince = Date.now(); this.tries = 0; }
    this.again();
  }

  private again(): void {
    if (Date.now() - this.troubleSince > (this.picture ? GIVE_UP_MS : GIVE_UP_FIRST_MS)) return this.finish('off');
    const was = this.status;
    this.status = 'connect';
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.connect(), PAUSES[Math.min(this.tries, PAUSES.length - 1)]);
    this.tries += 1;
    if (was !== 'connect') this.o.changed();
  }

  private finish(status: 'off' | 'over' | 'closed'): void {
    if (this.ended) return;
    this.status = status;
    if (this.timer) clearTimeout(this.timer);
    if (this.beat) clearInterval(this.beat);
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(); } catch { /* already closed */ }
    for (const id of [...this.waiting.keys()]) this.answer(id, status === 'off' ? { by: 'referee' } : { by: 'table', error: status === 'over' ? 'not_in_progress' : 'network' });
    if (status !== 'closed') this.o.changed();
  }

  private read(text: string): void {
    this.heardAt = Date.now();
    if (text === 'pong') return;
    let m: FromTable;
    try {
      m = JSON.parse(text) as FromTable;
    } catch {
      return;
    }
    if (m.t === 'pic') {
      const fresh = this.status !== 'on';
      this.status = 'on';
      this.tries = 0;
      if (fresh || !this.picture || m.version >= this.picture.version) this.picture = m;
      // The line was away: moves without an answer go again (the same id never counts twice).
      if (fresh) for (const [id, w] of this.waiting) this.post(id, w.action);
      this.o.changed();
    } else if (m.t === 'ack') this.answer(m.id, { by: 'table', error: m.e });
    else if (m.t === 'at') { if (isTableName(m.at)) { this.at = m.at; this.tries = 0; } }
    else if (m.t === 'said') this.o.said?.();
    else if (m.t === 'back' || m.t === 'no') this.finish('off');
    else if (m.t === 'over') this.finish('over');
  }

  private post(id: string, action: GameAction): void { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'act', id, a: action })); }

  private answer(id: string, a: ActAnswer): void {
    const w = this.waiting.get(id);
    if (!w) return;
    this.waiting.delete(id);
    clearTimeout(w.timer);
    w.done(a);
  }

  /** One move. `duplicate` = it had arrived the first time and only the answer was lost: accepted. */
  act(id: string, action: GameAction): Promise<ActAnswer> {
    if (this.status === 'off') return Promise.resolve({ by: 'referee' });
    if (this.ended) return Promise.resolve({ by: 'table', error: 'not_in_progress' });
    return new Promise((resolve) => {
      const w: Waiting = {
        action,
        done: (a) => resolve(a.by === 'table' && a.error === 'duplicate' ? { by: 'table', error: null } : a),
        timer: setTimeout(() => this.answer(id, { by: 'table', error: 'network' }), ACT_MS),
      };
      this.waiting.set(id, w);
      if (this.status === 'on') this.post(id, action);
    });
  }

  /** Somebody seems to have left the room: the server asks the database. */
  look(): void { if (this.status === 'on' && this.ws?.readyState === 1) this.ws.send('{"t":"look"}'); }

  /** I have written in the room's chat: the others fetch it. */
  said(): void { if (this.status === 'on' && this.ws?.readyState === 1) this.ws.send('{"t":"said"}'); }

  /** The app is in front again: do not wait for the next try. */
  wake(): void {
    if (this.ended) return;
    if (this.status === 'connect') {
      this.troubleSince = Date.now();
      this.tries = 0;
      if (!this.ws) { if (this.timer) clearTimeout(this.timer); void this.connect(); }
    } else if (this.ws && Date.now() - this.heardAt > TABLE_PING_MS * 1.5) this.drop(this.ws);
  }

  close(): void {
    this.look();
    this.finish('closed');
  }
}
