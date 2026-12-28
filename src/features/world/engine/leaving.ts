import type { RoomKind } from './roomClock.ts';
import type { UserId } from './types.ts';

/** What leaving does to a room when whoever runs it goes; the server decides (`leave_room`, `_reconcile_room`), this only says it beforehand. */
export type Leaving =
  /** Nothing to choose between: simply leave. */
  | { ask: false }
  /** `next`: who runs it then. A name when it is certain, otherwise one of the helpers, or whoever has been here longest. */
  | { ask: true; then: 'handover'; next: UserId | 'helper' | 'longest'; people: number }
  /** Only spectators or guests without a helper: it waits three minutes for its owner. */
  | { ask: true; then: 'waits'; people: number }
  /** Coins were paid and only spectators are left: it stays until its time is over. */
  | { ask: true; then: 'stays'; people: number };

export interface LeavingInput {
  me: UserId;
  /** I run it and am in it with a body. */
  isHost: boolean;
  kind: RoomKind | undefined;
  paid: boolean;
  /** Everybody in the room with a body, me included or not. */
  present: readonly UserId[];
  helpers: readonly UserId[];
  watchers: number;
}

export function leavingPlan({ me, isHost, kind, paid, present, helpers, watchers }: LeavingInput): Leaving {
  const others = present.filter((id) => id !== me);
  const people = others.length + watchers;
  if (!isHost || people === 0) return { ask: false };
  const near = helpers.filter((id) => others.includes(id));
  if (near.length > 0) return { ask: true, then: 'handover', next: near.length === 1 ? near[0]! : 'helper', people };
  const own = kind === 'private';
  if (others.length > 0 && (!own || paid)) return { ask: true, then: 'handover', next: others.length === 1 ? others[0]! : 'longest', people };
  return { ask: true, then: own && !paid ? 'waits' : 'stays', people };
}

/** Opening is free for three hours: a room with a password or a longer time has been paid for. The server's own word goes first. */
export function wasPaid(said: boolean | undefined, room: { access: string; createdAt: string }, expiresAt: number | null): boolean {
  if (said !== undefined) return said;
  return room.access === 'password' || (expiresAt !== null && expiresAt - Date.parse(room.createdAt) > 3.1 * 3_600_000);
}
