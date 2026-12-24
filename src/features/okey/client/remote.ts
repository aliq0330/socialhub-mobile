import type { Rack } from '../engine/assist.ts';
import type { GameConfig, Action, Seat } from '../engine/types.ts';
import type { AssistKind, ClientMsg, EmoteId, RoomFilter, RoomSettings, ServerMsg } from '../room/protocol.ts';
import { PROTOCOL_VERSION } from '../room/protocol.ts';
import type { OkeySession, SessionState } from './session.ts';
import { Store, emptyState } from './session.ts';

/** The browser/React Native WebSocket, as far as this class needs it (so tests can pass a fake). */
export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
}
export type SocketFactory = (url: string) => SocketLike;

export interface RemoteOptions {
  url: string;
  /** Supabase access token of the signed-in account (null when signed out: the server then refuses). */
  getToken: () => Promise<string | null>;
  name: string | null;
  socket?: SocketFactory;
  now?: () => number;
  /** Reconnect delays (ms); the last one repeats. */
  backoff?: number[];
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

const PING_MS = 8000;

/**
 * The phone's side of a table on the Okey server. It reconnects by itself (1, 2, 4, 8 s, then every 15 s) with the same account, which
 * puts the player back on their own seat; the state then comes from the server again, so nothing of the table is kept on the phone
 * that the server could not rebuild. A move is sent with an id and shown as accepted only when the server's next state says so.
 */
export class RemoteSession implements OkeySession {
  private store = new Store(emptyState(false));
  private ws: SocketLike | null = null;
  private opts: Required<Pick<RemoteOptions, 'backoff'>> & RemoteOptions;
  private attempt = 0;
  private retry: unknown = null;
  private disposed = false;
  private offset = 0;
  private chatId = 0;
  private aid = 0;
  private queue: ClientMsg[] = [];
  private wantQuick: ClientMsg | null = null;
  /** A word every few seconds, so the server knows this phone is still there. */
  private beat: unknown = null;

  constructor(opts: RemoteOptions) {
    this.opts = { backoff: [1000, 2000, 4000, 8000, 15000], ...opts };
    void this.open();
  }

  getState(): SessionState { return this.store.get(); }
  subscribe(l: () => void): () => void { return this.store.subscribe(l); }
  private now(): number { return (this.opts.now ?? Date.now)(); }

  private async open(): Promise<void> {
    if (this.disposed) return;
    this.store.set({ link: this.attempt === 0 ? 'connecting' : 'reconnecting' });
    let token: string | null = null;
    try { token = await this.opts.getToken(); } catch { token = null; }
    if (this.disposed) return;
    const make: SocketFactory = this.opts.socket ?? ((u) => new WebSocket(u) as unknown as SocketLike);
    let ws: SocketLike;
    try { ws = make(this.opts.url); } catch { this.scheduleRetry(); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, token, name: this.opts.name } satisfies ClientMsg));
      this.greet();
    };
    ws.onmessage = (ev) => { try { this.onMessage(JSON.parse(String(ev.data)) as ServerMsg); } catch { /* ignore a broken frame */ } };
    ws.onclose = () => { if (this.ws === ws) this.onClosed(); };
    ws.onerror = () => undefined;
  }

  private greet(): void {
    this.rest();
    const set = this.opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    this.beat = set(() => { this.send({ t: 'ping', at: Math.max(0, Math.round(this.now())) }); this.greet(); }, PING_MS);
  }

  private rest(): void {
    if (this.beat !== null) (this.opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>)))(this.beat);
    this.beat = null;
  }

  private onClosed(): void {
    this.rest();
    this.ws = null;
    if (this.disposed) return;
    const s = this.store.get();
    if (s.phase === 'closed' || s.phase === 'error') { this.store.set({ link: 'closed' }); return; }
    this.store.set({ link: 'reconnecting' });
    this.scheduleRetry();
  }

  private scheduleRetry(): void {
    const b = this.opts.backoff;
    const delay = b[Math.min(this.attempt, b.length - 1)] as number;
    this.attempt += 1;
    const set = this.opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    this.retry = set(() => { this.retry = null; void this.open(); }, delay);
  }

  private onMessage(m: ServerMsg): void {
    switch (m.t) {
      case 'welcome': {
        this.offset = m.now - this.now();
        this.store.set({ link: 'open', phase: m.resume ? (m.resume.status === 'lobby' ? 'lobby' : 'playing') : 'lobby', room: m.resume, error: null, chips: m.chips === true });
        const q = this.queue.splice(0);
        for (const x of q) this.send(x);
        if (this.wantQuick) { const g = this.wantQuick; this.wantQuick = null; if (!m.resume) this.send(g); }
        return;
      }
      case 'state': {
        const s = this.store.get();
        this.store.set({
          room: m.room, view: m.view, rack: m.rack, phase: m.room.status === 'lobby' ? 'lobby' : 'playing',
          turnEndsAt: m.turnEndsAt ? m.turnEndsAt - this.offset : 0, events: m.events, eventSeq: s.eventSeq + (m.events.length ? 1 : 0),
        });
        return;
      }
      case 'room': this.store.set({ room: m.room }); return;
      case 'rooms': this.store.set({ rooms: m.rooms }); return;
      case 'err': {
        const s = this.store.get();
        if (m.code === 'auth_required' || m.code === 'bad_version') { this.store.set({ phase: 'error', error: m.code, errorSeq: s.errorSeq + 1 }); this.disposeSocket(); return; }
        this.store.set({ error: m.code, errorSeq: s.errorSeq + 1 });
        return;
      }
      case 'closed': {
        this.store.set({ phase: m.reason === 'replaced' ? 'error' : 'closed', closedReason: m.reason, room: m.reason === 'replaced' ? this.store.get().room : null, view: m.reason === 'replaced' ? this.store.get().view : null });
        if (m.reason === 'replaced') this.disposeSocket();
        return;
      }
      case 'chat': {
        const s = this.store.get();
        this.store.set({ chat: [...s.chat, { id: ++this.chatId, seat: m.seat, userId: m.userId, text: m.text, at: this.now() }].slice(-60) });
        return;
      }
      case 'emote': {
        const s = this.store.get();
        this.store.set({ emotes: [...s.emotes.filter((e) => this.now() - e.at < 3000), { id: ++this.chatId, seat: m.seat, emote: m.id, at: this.now() }] });
        return;
      }
      case 'assist': {
        const s = this.store.get();
        this.store.set({ assist: { kind: m.kind, points: m.points, pairs: m.pairs, groups: m.groups, leftover: m.leftover, limit: m.limit, reachesLimit: m.reachesLimit, finishWith: m.finishWith, at: this.now() }, rack: m.rack ?? s.rack });
        return;
      }
      default: return;
    }
  }

  private send(m: ClientMsg): void {
    if (this.ws && this.ws.readyState === 1 && this.store.get().link === 'open') this.ws.send(JSON.stringify(m));
    else if (m.t !== 'move' && m.t !== 'ping' && m.t !== 'rack') this.queue.push(m); // moves are never replayed after a reconnect: the state decides
  }

  private disposeSocket(): void { this.rest(); const w = this.ws; this.ws = null; try { w?.close(); } catch { /* closed */ } }

  create(settings: RoomSettings): void { this.send({ t: 'create', settings }); }
  quick(game: GameConfig, stake = 0): void {
    const m: ClientMsg = stake > 0 ? { t: 'quick', game, stake } : { t: 'quick', game };
    if (this.store.get().link === 'open') this.send(m); else this.wantQuick = m;
  }
  join(code: string): void { this.send({ t: 'join', code: code.trim().toUpperCase() }); }
  start(): void { this.send({ t: 'start' }); }
  leave(): void { this.send({ t: 'leave' }); this.store.set({ phase: 'closed', closedReason: null, room: null, view: null }); }
  sit(seat: Seat): void { this.send({ t: 'sit', seat }); }
  kick(seat: Seat): void { this.send({ t: 'kick', seat }); }
  move(action: Action): void { this.send({ t: 'move', aid: `${this.now().toString(36)}-${++this.aid}`, action }); }
  setRack(slots: Rack): void { this.store.set({ rack: slots }); this.send({ t: 'rack', slots }); }
  assist(kind: AssistKind): void { this.send({ t: 'assist', kind }); }
  say(text: string): void { this.send({ t: 'say', text }); }
  emote(id: EmoteId): void { this.send({ t: 'emote', id }); }
  presence(p: 'online' | 'away'): void { this.send({ t: 'presence', presence: p }); }
  listRooms(filter: RoomFilter): void { this.send({ t: 'rooms', filter }); }
  nextHand(): void { this.send({ t: 'next' }); }

  dispose(): void {
    this.disposed = true;
    if (this.retry !== null) (this.opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>)))(this.retry);
    this.disposeSocket();
  }
}
