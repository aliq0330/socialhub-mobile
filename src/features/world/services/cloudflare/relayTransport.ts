import type { ControlEvent, TransportHandlers, TransportStatus, WorldTransport } from '../../engine/ports.ts';
import type { EmotePacket, MovePacket } from '../../engine/protocol.ts';
import { PING, PONG, RELAY_SUBPROTOCOL, frame, readRelayFrame } from '../../engine/relayProtocol.ts';
import type { RoomId } from '../../engine/types.ts';

/** The part of `WebSocket` the transport uses (React Native, the browser and Node all have it). */
export interface RelaySocket {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number): void;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onclose: ((e: unknown) => void) | null;
}

export interface RelayTransportOptions {
  /** Address of the relay, e.g. `wss://socialhub-rooms.example.workers.dev`. */
  url: string;
  getAccessToken: () => Promise<string | null>;
  createSocket?: (url: string, protocols: string[]) => RelaySocket;
  now?: () => number;
}

const OPEN = 1;
const JOIN_TIMEOUT_MS = 10_000;
const PING_MS = 10_000;
/** No frame and no pong for this long = the line is dead. */
const SILENT_MS = 25_000;
/** The relay keeps the token to re-check the membership; the app's session renews it about hourly. */
const TOKEN_MS = 5 * 60_000;

/**
 * Realtime transport over the Cloudflare room relay (`server/rooms/`). It behaves like the Supabase transport: any failure closes the
 * socket and reports it, and the engine's own backoff opens a new one. `subscribed` means the relay has sent who is here.
 */
export class CloudflareRelayTransport implements WorldTransport {
  private socket: RelaySocket | null = null;
  private joined = false;
  private timers: ReturnType<typeof setInterval>[] = [];
  private joinTimer: ReturnType<typeof setTimeout> | null = null;
  private heard = 0;
  private generation = 0;
  private readonly options: RelayTransportOptions;

  constructor(options: RelayTransportOptions) {
    this.options = options;
  }

  async open(roomId: RoomId, self: { userId: string; epoch: number; watching?: boolean }, handlers: TransportHandlers): Promise<void> {
    // Read the generation before the first await: a close() that arrives while this is waiting must win.
    const closing = this.close();
    const generation = this.generation;
    await closing;
    const token = await this.options.getAccessToken();
    if (generation !== this.generation) return; // closed or reopened meanwhile
    if (!token) return handlers.onStatus('error');

    const now = this.options.now ?? Date.now;
    const create = this.options.createSocket ?? ((url: string, protocols: string[]) => new WebSocket(url, protocols) as unknown as RelaySocket);
    let ws: RelaySocket;
    try {
      ws = create(`${this.options.url.replace(/\/+$/, '')}/room/${roomId}?e=${self.epoch}`, [RELAY_SUBPROTOCOL, token]);
    } catch {
      return handlers.onStatus('error');
    }
    this.socket = ws;
    this.heard = now();
    const fail = (status: TransportStatus): void => {
      if (this.socket !== ws) return;
      this.shut();
      handlers.onStatus(status);
    };
    this.joinTimer = setTimeout(() => fail('timed_out'), JOIN_TIMEOUT_MS);
    this.timers.push(
      setInterval(() => {
        // The relay has closed (removed, token expired) but the line is not down yet: no need to wait for it.
        if (ws.readyState > OPEN) return fail('closed');
        if (now() - this.heard > SILENT_MS) return fail('timed_out');
        this.raw(PING);
      }, PING_MS),
      setInterval(() => {
        void this.options.getAccessToken().then((fresh) => {
          if (fresh && this.socket === ws) this.raw(frame('a', fresh));
        });
      }, TOKEN_MS),
    );

    ws.onmessage = (e) => {
      if (this.socket !== ws || typeof e.data !== 'string') return;
      this.heard = now();
      if (e.data === PONG) return;
      const f = readRelayFrame(e.data);
      if (!f) return;
      if (f.kind === 'm') handlers.onMove(f.packet);
      else if (f.kind === 'e') handlers.onEmote(f.packet);
      else if (f.kind === 'c') handlers.onControl(f.event);
      else if (f.kind === 'n') for (const p of f.packets) handlers.onMove(p);
      else if (f.kind === 'v') handlers.onWatchers?.(f.count);
      else if (f.kind === 'g') handlers.onWatchEmote?.(f.packet);
      else if (f.kind === 'q') handlers.onAsked?.();
      else {
        if (!this.joined) {
          this.joined = true;
          if (this.joinTimer) clearTimeout(this.joinTimer);
          handlers.onStatus('subscribed');
        }
        handlers.onPresence(f.members);
      }
    };
    ws.onerror = () => fail('error');
    ws.onclose = () => fail('closed');
  }

  async close(): Promise<void> {
    this.generation += 1;
    this.shut();
  }

  private shut(): void {
    const ws = this.socket;
    this.socket = null;
    this.joined = false;
    if (this.joinTimer) clearTimeout(this.joinTimer);
    this.joinTimer = null;
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    if (!ws) return;
    try {
      ws.close(1000);
    } catch {
      // never connected
    }
  }

  private raw(data: string): void {
    if (this.socket?.readyState !== OPEN) return;
    try {
      this.socket.send(data);
    } catch {
      // the close handler reports it
    }
  }

  sendMove(packet: MovePacket): void {
    if (this.joined) this.raw(frame('m', packet));
  }
  sendEmote(packet: EmotePacket): void {
    if (this.joined) this.raw(frame('e', packet));
  }
  sendAway(packet: MovePacket): void {
    if (this.joined) this.raw(frame('w', packet));
  }
  sendControl(event: ControlEvent): void {
    if (this.joined) this.raw(frame('c', event));
  }
}
