import type { RoomId, UserId } from './types.ts';

export type VenueEventType =
  | 'room.created'
  | 'room.closed'
  | 'room.locked'
  | 'room.unlocked'
  | 'participant.joined'
  | 'participant.left'
  | 'participant.kicked'
  | 'participant.banned'
  | 'participant.unbanned'
  | 'participant.muted'
  | 'participant.unmuted'
  | 'participant.role-changed'
  | 'participant.zone-changed'
  | 'host.changed'
  | 'phase.changed'
  | 'interaction';

/**
 * Envelope for everything that happens in a room. The same shape is meant to
 * travel over a future realtime channel (e.g. Supabase Realtime broadcast).
 */
export interface VenueEvent {
  id: string;
  roomId: RoomId;
  type: VenueEventType;
  /** Epoch milliseconds. */
  at: number;
  actorId?: UserId;
  targetId?: UserId;
  data?: Record<string, string | number | boolean | null>;
}

export type Unsubscribe = () => void;

export class EventBus<T> {
  private readonly listeners = new Set<(event: T) => void>();

  subscribe(listener: (event: T) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: T): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}
