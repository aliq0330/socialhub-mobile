import { isMovePacket, encodeMove, movementFromCode, type MovePacket } from './protocol.ts';
import { shortestAngleDelta, validateRemoteMove, type MoveRejection } from './movement.ts';
import { offRoute, readRoute } from './route.ts';
import type { PlayerState, Vec2, WorldLayout } from './types.ts';

export interface SyncOptions {
  /** Minimum time between two move packets: 250 ms, four a second. Setting off, stopping and turning sharply go out sooner (`URGENT_MS`). */
  intervalMs: number;
  /** Keep-alive: send even when nothing changed. Newcomers are told at once by everybody, so this is only a safety net. */
  heartbeatMs: number;
  /** Positions closer than this (metres) and equal rotation/movement are "unchanged". */
  epsilon: number;
}

export const DEFAULT_SYNC: SyncOptions = { intervalMs: 250, heartbeatMs: 10_000, epsilon: 0.02 };
/** A change others should see at once waits only this long after the last packet. */
export const URGENT_MS = 100;
/** Where somebody came to rest is said once more after this long: a lost last packet would leave them a metre off until the next keep-alive. */
export const REST_AGAIN_MS = 500;
const SHARP_TURN = 0.6;

/**
 * Decides when the local state is worth sending. Pure: feed it the time and the state, get back a packet or null.
 * Standing still costs one packet per `heartbeatMs`, and one more after coming to rest; moving costs one per `intervalMs`.
 */
export class MoveSender {
  readonly options: SyncOptions;
  private lastSentAt = -Infinity;
  private lastSent: MovePacket | null = null;
  private seq = 0;
  /** The last packet said where they rest, and was not repeated yet. */
  private again = false;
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
    this.again = false;
  }

  /** `route`: the way they walk now by themselves; everybody else draws it. */
  poll(now: number, state: PlayerState, force = false, route?: readonly Vec2[]): MovePacket | null {
    const since = now - this.lastSentAt;
    if (!force && since < Math.min(URGENT_MS, this.options.intervalMs)) return null;
    const next = encodeMove(state, this.epoch, this.seq + 1, route);
    const prev = this.lastSent;
    if (!force && since < this.options.intervalMs) {
      const turned = prev ? Math.abs(shortestAngleDelta(prev.r, next.r)) : 0;
      if (prev && next.m === prev.m && !(turned > SHARP_TURN && next.m !== 'i')) return null;
    }
    const changed =
      !prev ||
      next.m !== prev.m ||
      next.k !== prev.k ||
      next.l !== prev.l ||
      Math.abs(next.r - prev.r) > 0.05 ||
      Math.hypot(next.x - prev.x, next.z - prev.z) > this.options.epsilon;
    const repeat = !changed && this.again && since >= REST_AGAIN_MS;
    if (!force && !changed && !repeat && since < this.options.heartbeatMs) return null;
    this.again = changed && prev !== null && next.m !== 'w';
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
  /** They walk this way now, by themselves. */
  route: Vec2[] | null;
}

interface Track {
  epoch: number;
  seq: number;
  at: number;
  x: number;
  z: number;
  /** The way they announced, from where they set off. */
  route: Vec2[] | null;
}

/** So far from the announced way somebody may stop or turn (they were a moment further than we thought, or stepped aside to sit). */
const OFF_ROUTE = 2;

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
    const route = readRoute(raw.p);
    const b = this.layout.bounds;
    if (route?.some((p) => p.x < b.minX - 0.5 || p.x > b.maxX + 0.5 || p.z < b.minZ - 0.5 || p.z > b.maxZ + 0.5)) return this.drop('out_of_bounds');
    // Whoever walked an announced way may be anywhere on it by now.
    const onWay = sameEpoch && t.route !== null && offRoute(t.route, raw) <= OFF_ROUTE;
    const verdict = validateRemoteMove(this.layout, sameEpoch && !onWay ? t : null, { x: raw.x, z: raw.z, rot: raw.r, movement: movementFromCode(raw.m) }, sameEpoch ? (now - t!.at) / 1000 : 1);
    if (verdict) return this.drop(verdict);
    this.tracks.set(raw.u, { epoch: raw.e, seq: raw.s, at: now, x: raw.x, z: raw.z, route: route ? [{ x: raw.x, z: raw.z }, ...route] : null });
    this.accepted += 1;
    return { userId: raw.u, state: { x: raw.x, z: raw.z, rot: raw.r, movement: movementFromCode(raw.m), seatId: raw.k ?? null, ...(raw.l ? { level: raw.l } : {}) }, route };
  }

  /** Same stale/epoch rules for non-movement packets (emotes). Returns true if accepted. */
  acceptSequence(userId: string, epoch: number, seq: number, kind: 'emote'): boolean {
    const key = `${kind}:${userId}`;
    const t = this.tracks.get(key);
    if (t && (epoch < t.epoch || (epoch === t.epoch && seq <= t.seq))) return false;
    this.tracks.set(key, { epoch, seq, at: 0, x: 0, z: 0, route: null });
    return true;
  }
}
