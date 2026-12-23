import { isMovePacket, encodeMove, movementFromCode, type MovePacket } from './protocol.ts';
import { validateRemoteMove, type MoveRejection } from './movement.ts';
import type { PlayerState, WorldLayout } from './types.ts';

export interface SyncOptions {
  /** Minimum time between two move packets. 80 ms ≈ 12.5 Hz (start of the 10–15 Hz range). */
  intervalMs: number;
  /** Keep-alive: send even when nothing changed, so late joiners and interpolation see a recent state. */
  heartbeatMs: number;
  /** Positions closer than this (metres) and equal rotation/movement are "unchanged". */
  epsilon: number;
}

export const DEFAULT_SYNC: SyncOptions = { intervalMs: 80, heartbeatMs: 1000, epsilon: 0.02 };

/**
 * Minimum time between two move packets for a room of this size. Every packet is delivered to everyone else, so the load of a room
 * grows with the SQUARE of its size (docs/REALTIME-SYNC.md). Rooms up to 25 keep today's 80 ms (12.5 Hz); only the big ones slow down.
 * The remote interpolation buffer already smooths sparser packets. Not measured on phones yet: tune from real numbers.
 */
export function moveIntervalForRoomSize(players: number): number {
  if (players <= 25) return DEFAULT_SYNC.intervalMs;
  if (players <= 40) return 100;
  return 125;
}

/**
 * Decides when the local state is worth sending. Pure: feed it the time and the state, get back a packet or null.
 * Standing still costs one packet per `heartbeatMs`; moving costs one per `intervalMs`.
 */
export class MoveSender {
  readonly options: SyncOptions;
  private lastSentAt = -Infinity;
  private lastSent: MovePacket | null = null;
  private seq = 0;
  epoch: number;
  sentCount = 0;

  constructor(epoch: number, options: Partial<SyncOptions> = {}) {
    this.epoch = epoch;
    this.options = { ...DEFAULT_SYNC, ...options };
  }

  /** New session (rejoin): restart numbering under a higher epoch so receivers accept it. */
  newEpoch(epoch: number): void {
    this.epoch = epoch;
    this.seq = 0;
    this.lastSent = null;
    this.lastSentAt = -Infinity;
  }

  setIntervalMs(ms: number): void {
    (this.options as SyncOptions).intervalMs = Math.max(33, ms);
  }

  poll(now: number, state: PlayerState, force = false): MovePacket | null {
    const since = now - this.lastSentAt;
    if (!force && since < this.options.intervalMs) return null;
    const next = encodeMove(state, this.epoch, this.seq + 1);
    const prev = this.lastSent;
    const changed =
      !prev ||
      next.m !== prev.m ||
      next.k !== prev.k ||
      next.l !== prev.l ||
      Math.abs(next.r - prev.r) > 0.05 ||
      Math.hypot(next.x - prev.x, next.z - prev.z) > this.options.epsilon;
    if (!force && !changed && since < this.options.heartbeatMs) return null;
    this.seq += 1;
    this.lastSent = next;
    this.lastSentAt = now;
    this.sentCount += 1;
    return next;
  }
}

export type DropReason = MoveRejection | 'malformed' | 'stale_seq' | 'stale_epoch' | 'self' | 'unknown_player';

export interface AcceptedMove {
  userId: string;
  state: Pick<PlayerState, 'x' | 'z' | 'rot' | 'movement' | 'seatId' | 'level'>;
}

interface Track {
  epoch: number;
  seq: number;
  at: number;
  x: number;
  z: number;
}

/**
 * Receiver side: drops malformed, own, stale (old epoch / old or repeated seq) and physically impossible packets.
 * `knownPlayers` is the presence list: data from someone not in the room is ignored (ghost packets after a leave).
 */
export class MoveReceiver {
  private readonly tracks = new Map<string, Track>();
  readonly dropped: Record<string, number> = {};
  accepted = 0;

  private readonly layout: WorldLayout;
  private readonly selfId: string;

  constructor(layout: WorldLayout, selfId: string) {
    this.layout = layout;
    this.selfId = selfId;
  }

  private drop(reason: DropReason): null {
    this.dropped[reason] = (this.dropped[reason] ?? 0) + 1;
    return null;
  }

  /** Forget a player (left the room). A later rejoin starts a fresh epoch. */
  forget(userId: string): void {
    this.tracks.delete(userId);
  }

  clear(): void {
    this.tracks.clear();
  }

  accept(raw: unknown, now: number, isKnown: (userId: string) => boolean): AcceptedMove | null {
    if (!isMovePacket(raw)) return this.drop('malformed');
    if (raw.u === this.selfId) return this.drop('self');
    if (!isKnown(raw.u)) return this.drop('unknown_player');
    const t = this.tracks.get(raw.u);
    if (t) {
      if (raw.e < t.epoch) return this.drop('stale_epoch');
      if (raw.e === t.epoch && raw.s <= t.seq) return this.drop('stale_seq');
    }
    const sameEpoch = !!t && t.epoch === raw.e;
    const verdict = validateRemoteMove(this.layout, sameEpoch ? t : null, { x: raw.x, z: raw.z, rot: raw.r, movement: movementFromCode(raw.m) }, sameEpoch ? (now - t!.at) / 1000 : 1);
    if (verdict) return this.drop(verdict);
    this.tracks.set(raw.u, { epoch: raw.e, seq: raw.s, at: now, x: raw.x, z: raw.z });
    this.accepted += 1;
    return { userId: raw.u, state: { x: raw.x, z: raw.z, rot: raw.r, movement: movementFromCode(raw.m), seatId: raw.k ?? null, ...(raw.l ? { level: raw.l } : {}) } };
  }

  /** Same stale/epoch rules for non-movement packets (emotes). Returns true if accepted. */
  acceptSequence(userId: string, epoch: number, seq: number, kind: 'emote'): boolean {
    const key = `${kind}:${userId}`;
    const t = this.tracks.get(key);
    if (t && (epoch < t.epoch || (epoch === t.epoch && seq <= t.seq))) return false;
    this.tracks.set(key, { epoch, seq, at: 0, x: 0, z: 0 });
    return true;
  }
}
