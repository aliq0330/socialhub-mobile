import type { VenueRuntime } from '../venue-core/runtime.ts';
import type { RoomId, UserId, ZoneId } from '../venue-core/types.ts';

export type PresenceStatus = 'active' | 'idle' | 'away' | 'disconnected';

/** Wire-friendly presence record (maps 1:1 onto a Supabase Realtime presence payload). */
export interface PresenceState {
  userId: UserId;
  roomId: RoomId;
  status: PresenceStatus;
  lastSeenAt: number;
  zoneId?: ZoneId | null;
}

export interface PresenceConfig {
  /** No heartbeat for this long -> `idle`. */
  idleAfterMs: number;
  /** No heartbeat for this long -> `disconnected`. */
  disconnectAfterMs: number;
}

export const DEFAULT_PRESENCE_CONFIG: PresenceConfig = { idleAfterMs: 60_000, disconnectAfterMs: 180_000 };

export interface PresenceChange {
  userId: UserId;
  roomId: RoomId;
  from: PresenceStatus;
  to: PresenceStatus;
}

/**
 * Heartbeat-based presence. The tracker only computes states; deciding what a
 * `disconnected` user means (usually: remove from the room) is the caller's job.
 */
export class PresenceTracker {
  private readonly states = new Map<string, PresenceState>();
  private readonly runtime: VenueRuntime;
  private readonly config: PresenceConfig;

  constructor(runtime: VenueRuntime, config: Partial<PresenceConfig> = {}) {
    this.runtime = runtime;
    this.config = { ...DEFAULT_PRESENCE_CONFIG, ...config };
  }

  private key(roomId: RoomId, userId: UserId): string {
    return `${roomId}::${userId}`;
  }

  track(roomId: RoomId, userId: UserId, zoneId: ZoneId | null = null): PresenceState {
    const state: PresenceState = { userId, roomId, status: 'active', lastSeenAt: this.runtime.now(), zoneId };
    this.states.set(this.key(roomId, userId), state);
    return { ...state };
  }

  /** Returns false when the user is not tracked (e.g. already disconnected and removed). */
  heartbeat(roomId: RoomId, userId: UserId): boolean {
    const state = this.states.get(this.key(roomId, userId));
    if (!state) return false;
    state.lastSeenAt = this.runtime.now();
    if (state.status !== 'away') state.status = 'active';
    return true;
  }

  /** `away` is user-declared and is not downgraded to `idle` by the sweep. */
  setAway(roomId: RoomId, userId: UserId, away: boolean): boolean {
    const state = this.states.get(this.key(roomId, userId));
    if (!state) return false;
    state.status = away ? 'away' : 'active';
    state.lastSeenAt = this.runtime.now();
    return true;
  }

  setZone(roomId: RoomId, userId: UserId, zoneId: ZoneId | null): void {
    const state = this.states.get(this.key(roomId, userId));
    if (state) state.zoneId = zoneId;
  }

  untrack(roomId: RoomId, userId: UserId): void {
    this.states.delete(this.key(roomId, userId));
  }

  get(roomId: RoomId, userId: UserId): PresenceState | undefined {
    const state = this.states.get(this.key(roomId, userId));
    return state ? { ...state } : undefined;
  }

  list(roomId: RoomId): PresenceState[] {
    return [...this.states.values()].filter((s) => s.roomId === roomId).map((s) => ({ ...s }));
  }

  /** Recomputes idle/disconnected from elapsed time. Returns what changed. */
  sweep(): PresenceChange[] {
    const now = this.runtime.now();
    const changes: PresenceChange[] = [];
    for (const state of this.states.values()) {
      const silent = now - state.lastSeenAt;
      let next: PresenceStatus = state.status;
      if (silent >= this.config.disconnectAfterMs) next = 'disconnected';
      else if (silent >= this.config.idleAfterMs && state.status === 'active') next = 'idle';
      if (next !== state.status) {
        changes.push({ userId: state.userId, roomId: state.roomId, from: state.status, to: next });
        state.status = next;
      }
    }
    return changes;
  }
}
