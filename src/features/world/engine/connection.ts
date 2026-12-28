/**
 * Connection state machine for one room session. Pure: `dispatch(event)` returns the effects the caller must
 * perform (open the channel, schedule a retry, rejoin on the backend, ...). No timers, sockets or React here,
 * so every reconnect/background/kick path is unit-testable.
 */

export type ConnectionPhase = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'suspended' | 'offline' | 'ended';

export type EndReason = 'left' | 'kicked' | 'room_closed' | 'closed_by_host' | 'replaced' | 'banned' | 'removed' | 'failed' | 'watch_off';

export type ConnectionEvent =
  | { type: 'connect'; now: number }
  | { type: 'transport_up'; now: number }
  | { type: 'transport_down'; now: number }
  | { type: 'network_offline'; now: number }
  | { type: 'network_online'; now: number }
  | { type: 'background'; now: number }
  | { type: 'foreground'; now: number }
  | { type: 'retry_timer'; now: number }
  | { type: 'manual_retry'; now: number }
  | { type: 'end'; reason: EndReason; now: number };

export type ConnectionEffect =
  | { type: 'open'; /** The backend lease may have lapsed: rejoin through the RPC before opening the channel. */ rejoin: boolean }
  | { type: 'close' }
  | { type: 'schedule_retry'; delayMs: number }
  | { type: 'cancel_retry' }
  | { type: 'start_heartbeat' }
  | { type: 'stop_heartbeat' }
  | { type: 'resync' }
  | { type: 'ended'; reason: EndReason };

export interface ConnectionOptions {
  baseDelayMs: number;
  maxDelayMs: number;
  /** Attempts before giving up and showing the offline screen (manual retry restarts). */
  maxAttempts: number;
  /** Backend membership lease in ms (`room_stale_after()` = 75 s). */
  leaseMs: number;
  /** Rejoin instead of resume when the app was away longer than `leaseMs - marginMs` (the last heartbeat may be 20 s older than the leaving). */
  marginMs: number;
  /** 0..1 random source, injectable for tests. */
  random: () => number;
}

export const DEFAULT_CONNECTION: ConnectionOptions = { baseDelayMs: 500, maxDelayMs: 15_000, maxAttempts: 8, leaseMs: 75_000, marginMs: 30_000, random: Math.random };

export class ConnectionManager {
  phase: ConnectionPhase = 'idle';
  attempts = 0;
  endReason: EndReason | null = null;
  private suspendedAt = 0;
  /** Phase to return to after being offline/suspended. */
  private readonly opts: ConnectionOptions;

  constructor(opts: Partial<ConnectionOptions> = {}) {
    this.opts = { ...DEFAULT_CONNECTION, ...opts };
  }

  /** Exponential backoff with jitter: 0.5 s, 1 s, 2 s, ... capped, ±25 %. */
  delayFor(attempt: number): number {
    const raw = Math.min(this.opts.maxDelayMs, this.opts.baseDelayMs * 2 ** Math.max(0, attempt - 1));
    return Math.round(raw * (0.75 + this.opts.random() * 0.5));
  }

  private startReconnect(rejoin: boolean): ConnectionEffect[] {
    this.phase = 'reconnecting';
    this.attempts = 0;
    return [{ type: 'cancel_retry' }, { type: 'open', rejoin }];
  }

  dispatch(e: ConnectionEvent): ConnectionEffect[] {
    if (this.phase === 'ended') return [];
    switch (e.type) {
      case 'connect':
        if (this.phase !== 'idle') return [];
        this.phase = 'connecting';
        return [{ type: 'open', rejoin: false }];

      case 'transport_up':
        if (this.phase !== 'connecting' && this.phase !== 'reconnecting') return [];
        this.phase = 'connected';
        this.attempts = 0;
        return [{ type: 'cancel_retry' }, { type: 'start_heartbeat' }, { type: 'resync' }];

      case 'transport_down':
        if (this.phase !== 'connected' && this.phase !== 'connecting') return [];
        this.phase = 'reconnecting';
        this.attempts = 1;
        return [{ type: 'schedule_retry', delayMs: this.delayFor(1) }];

      case 'retry_timer':
        if (this.phase !== 'reconnecting') return [];
        if (this.attempts >= this.opts.maxAttempts) {
          this.phase = 'offline';
          return [{ type: 'stop_heartbeat' }, { type: 'close' }];
        }
        this.attempts += 1;
        return [{ type: 'open', rejoin: false }, { type: 'schedule_retry', delayMs: this.delayFor(this.attempts) }];

      case 'network_offline':
        if (this.phase === 'suspended' || this.phase === 'offline' || this.phase === 'idle') return [];
        this.phase = 'offline';
        return [{ type: 'cancel_retry' }, { type: 'close' }];

      case 'network_online':
        if (this.phase !== 'offline') return [];
        return this.startReconnect(false);

      case 'manual_retry':
        if (this.phase !== 'offline') return [];
        return this.startReconnect(true);

      case 'background':
        if (this.phase === 'idle' || this.phase === 'suspended') return [];
        this.phase = 'suspended';
        this.suspendedAt = e.now;
        return [{ type: 'cancel_retry' }, { type: 'stop_heartbeat' }, { type: 'close' }];

      case 'foreground': {
        if (this.phase !== 'suspended') return [];
        const away = e.now - this.suspendedAt;
        return this.startReconnect(away > this.opts.leaseMs - this.opts.marginMs);
      }

      case 'end':
        this.phase = 'ended';
        this.endReason = e.reason;
        return [{ type: 'cancel_retry' }, { type: 'stop_heartbeat' }, { type: 'close' }, { type: 'ended', reason: e.reason }];
    }
  }

  /** Whether movement should be sent/applied right now. */
  get isLive(): boolean {
    return this.phase === 'connected';
  }

  /** Coarse state for the status chip. */
  get publicState(): 'connected' | 'reconnecting' | 'offline' {
    if (this.phase === 'connected') return 'connected';
    // `suspended`: the app is in the background and reconnects by itself, so nobody is told "offline" on the way out or back.
    if (this.phase === 'connecting' || this.phase === 'reconnecting' || this.phase === 'suspended') return 'reconnecting';
    return 'offline';
  }
}
