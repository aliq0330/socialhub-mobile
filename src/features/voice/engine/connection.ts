/**
 * The connection of one media session as a pure state machine (Phase 6.4 groundwork). A real provider adapter reports facts
 * ("socket opened", "dropped"); this decides what the UI may show. There is no state called "connected" without the adapter
 * having said so: the demo and unavailable providers never reach it.
 */

export type ConnectionState = 'idle' | 'requestingToken' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'disconnected';

export type ConnectionEvent =
  | { type: 'join' }
  | { type: 'tokenGranted' }
  | { type: 'tokenDenied' }
  | { type: 'connected' }
  | { type: 'dropped' }
  | { type: 'reconnected' }
  | { type: 'gaveUp' }
  | { type: 'leave' }
  | { type: 'removedByHost' };

export interface Connection {
  state: ConnectionState;
  /** Reconnect attempts since the last good connection. */
  attempts: number;
  /** Set when the session ended for a reason the user should read. */
  reason: 'denied' | 'removed' | 'network' | null;
}

export const initialConnection: Connection = { state: 'idle', attempts: 0, reason: null };
export const MAX_RECONNECT_ATTEMPTS = 6;

export function reduceConnection(c: Connection, e: ConnectionEvent): Connection {
  switch (e.type) {
    case 'join':
      return c.state === 'idle' || c.state === 'failed' || c.state === 'disconnected' ? { state: 'requestingToken', attempts: 0, reason: null } : c;
    case 'tokenGranted':
      return c.state === 'requestingToken' ? { ...c, state: 'connecting' } : c;
    case 'tokenDenied':
      return c.state === 'requestingToken' ? { state: 'failed', attempts: 0, reason: 'denied' } : c;
    case 'connected':
      return c.state === 'connecting' ? { state: 'connected', attempts: 0, reason: null } : c;
    case 'dropped':
      if (c.state !== 'connected' && c.state !== 'reconnecting') return c;
      return c.attempts >= MAX_RECONNECT_ATTEMPTS ? { state: 'failed', attempts: c.attempts, reason: 'network' } : { state: 'reconnecting', attempts: c.attempts + 1, reason: null };
    case 'reconnected':
      return c.state === 'reconnecting' ? { state: 'connected', attempts: 0, reason: null } : c;
    case 'gaveUp':
      return c.state === 'reconnecting' || c.state === 'connecting' ? { state: 'failed', attempts: c.attempts, reason: 'network' } : c;
    case 'leave':
      return c.state === 'idle' || c.state === 'disconnected' ? c : { state: 'disconnected', attempts: 0, reason: null };
    case 'removedByHost':
      return c.state === 'idle' || c.state === 'disconnected' ? c : { state: 'disconnected', attempts: 0, reason: 'removed' };
    default:
      return c;
  }
}

/** Wait before reconnect attempt number `attempt` (1-based): 1 s, 2 s, 4 s ... capped at 30 s, with up to 25 % jitter (`random` in [0,1)). */
export function reconnectDelayMs(attempt: number, random: number): number {
  const base = Math.min(30_000, 1000 * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (1 + 0.25 * Math.min(0.999999, Math.max(0, random))));
}

/** The microphone / camera buttons are usable only while really connected. */
export const canUseControls = (c: Connection): boolean => c.state === 'connected';
