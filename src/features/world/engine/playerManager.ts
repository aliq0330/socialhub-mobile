import { AnimationController } from './animation.ts';
import { ROOM_INTERPOLATION, SnapshotBuffer, type InterpolationOptions } from './interpolation.ts';
import { RemoteEmoteLimiter, type PlayerAnimation } from '../../../shared/venue/emotes.ts';
import { normalizeAngle, shortestAngleDelta, WALK_SPEED } from './movement.ts';
import type { PairClipId } from '../../avatar/public.ts';
import type { PresenceMember } from './ports.ts';
import { alongRoute } from './route.ts';
import type { MovementState, PlayerInfo, PlayerState, Vec2 } from './types.ts';
import { translate } from '../../../core/i18n/translate.ts';

export interface RemotePlayer {
  info: PlayerInfo;
  epoch: number;
  buffer: SnapshotBuffer;
  movement: MovementState;
  seatId: string | null;
  level: number;
  rot: number;
  anim: AnimationController;
  lastEmote: { id: string; at: number } | null;
  away: boolean;
  /** They walk by themselves: the way from where they set off, and when. */
  route: { points: Vec2[]; at: number } | null;
  /** Where they were drawn last. */
  drawn: { x: number; z: number; rot: number; at: number } | null;
}

/** How quickly somebody on an announced way turns round a corner (per second). */
const TURN_RATE = 9;

/** A movement for two (or the signing) and the second of it that is shown now: calculated from the clock, so everybody sees the same. */
export interface HeldClip {
  clip: PairClipId;
  at: number;
}

export interface RenderPlayer extends PlayerState {
  /** Reaction shown above the head (an emote id with `kind: 'reaction'`). */
  reaction?: string | null;
  info: PlayerInfo;
  isSelf: boolean;
  /** Their app is in the background: they stand here until they return. */
  away?: boolean;
  /** A spectator on their own phone: only they see themselves, transparent. */
  ghost?: boolean;
  /** A ceremony holds them in a movement at this second of it (`StagePose.held`). */
  held?: HeldClip | null;
}

/** Placeholder identity shown until the roster has the real name (never blocks rendering). */
export function unknownPlayer(userId: string): PlayerInfo {
  return { userId, displayName: translate('multiplayer.unknownPlayer.player'), username: '', avatarUrl: null, isHost: false, isModerator: false, muted: false };
}

/** A packet from nearer than this goes on from where the person is on the screen; from farther away they jump. */
const SEEN_NEAR = 3;

/** Remote players of the room: roster info, interpolation buffer, animation, emote spam limits. */
export class PlayerManager {
  private readonly players = new Map<string, RemotePlayer>();
  private readonly limiter = new RemoteEmoteLimiter();
  private readonly interp: Partial<InterpolationOptions>;
  private readonly selfId: string;

  constructor(selfId: string, interp: Partial<InterpolationOptions> = ROOM_INTERPOLATION) {
    this.selfId = selfId;
    this.interp = interp;
  }

  get count(): number {
    return this.players.size;
  }

  has(userId: string): boolean {
    return this.players.has(userId);
  }

  get(userId: string): RemotePlayer | undefined {
    return this.players.get(userId);
  }

  ids(): string[] {
    return [...this.players.keys()];
  }

  takenSeats(): Set<string> {
    const s = new Set<string>();
    for (const p of this.players.values()) if (p.movement === 'sit' && p.seatId) s.add(p.seatId);
    return s;
  }

  setInfo(info: PlayerInfo): void {
    const p = this.players.get(info.userId);
    if (p) p.info = info;
  }

  /** Reconciles with the Presence list. Returns who joined, who left and whether somebody is back from the background, so the caller can announce and clean up. */
  syncPresence(members: readonly PresenceMember[], infoFor: (userId: string) => PlayerInfo | undefined): { joined: string[]; left: string[]; returned: boolean } {
    const joined: string[] = [];
    const left: string[] = [];
    let returned = false;
    const present = new Set<string>();
    for (const m of members) {
      if (m.userId === this.selfId) continue;
      present.add(m.userId);
      const existing = this.players.get(m.userId);
      if (!existing) {
        this.players.set(m.userId, {
          info: infoFor(m.userId) ?? unknownPlayer(m.userId),
          epoch: m.epoch,
          buffer: new SnapshotBuffer(this.interp),
          movement: 'idle',
          seatId: null,
          level: 0,
          rot: 0,
          anim: new AnimationController(),
          lastEmote: null,
          away: m.away === true,
          route: null,
          drawn: null,
        });
        joined.push(m.userId);
      } else {
        if (existing.away && !m.away) returned = true;
        existing.away = m.away === true;
        if (m.epoch > existing.epoch) {
          // They rejoined (new session): drop the old trail so the avatar doesn't glide from the old spot.
          existing.epoch = m.epoch;
          existing.buffer.clear();
          existing.route = null;
          existing.drawn = null;
        }
      }
    }
    for (const id of [...this.players.keys()]) {
      if (!present.has(id)) {
        this.players.delete(id);
        this.limiter.forget(id);
        left.push(id);
      }
    }
    return { joined, left, returned };
  }

  clear(): void {
    this.players.clear();
  }

  applyMove(userId: string, state: { x: number; z: number; rot: number; movement: MovementState; seatId: string | null; level?: number }, now: number, route: readonly Vec2[] | null = null): void {
    const p = this.players.get(userId);
    if (!p) return;
    const seen = p.drawn && Math.hypot(p.drawn.x - state.x, p.drawn.z - state.z) < SEEN_NEAR ? p.drawn : null;
    if (route) {
      p.route = { points: [seen ?? { x: state.x, z: state.z }, ...route], at: now };
      p.buffer.clear();
    } else if (p.route) {
      p.route = null;
      if (seen) p.buffer.restart(now, seen.x, seen.z, seen.rot); else p.buffer.clear();
    }
    if (!route) p.buffer.push({ at: now, x: state.x, z: state.z, rot: state.rot, moving: state.movement === 'walk' || state.movement === 'run' });
    p.movement = state.movement;
    p.seatId = state.seatId;
    p.level = state.level ?? 0;
    p.rot = state.rot;
  }

  /** Returns false when the remote emote is dropped by the spam limiter. */
  applyEmote(userId: string, emoteId: string, now: number): boolean {
    const p = this.players.get(userId);
    if (!p) return false;
    if (!this.limiter.allow(userId, now)) return false;
    if (p.anim.play(emoteId, now) === null) return false;
    p.lastEmote = { id: emoteId, at: now };
    return true;
  }

  private walking(p: RemotePlayer, route: NonNullable<RemotePlayer['route']>, now: number): { x: number; z: number; rot: number; done: boolean } {
    const at = alongRoute(route.points, (WALK_SPEED * (now - route.at)) / 1000);
    if (!p.drawn) return at;
    const turn = shortestAngleDelta(p.drawn.rot, at.rot) * (1 - Math.exp(-TURN_RATE * Math.max(0, now - p.drawn.at) / 1000));
    return { ...at, rot: normalizeAngle(p.drawn.rot + turn) };
  }

  render(now: number): RenderPlayer[] {
    const out: RenderPlayer[] = [];
    for (const [userId, p] of this.players) {
      const way = p.route ? this.walking(p, p.route, now) : null;
      const pos = way ?? p.buffer.sample(now);
      if (!pos) continue;
      p.drawn = { x: pos.x, z: pos.z, rot: pos.rot, at: now };
      if (way) p.movement = way.done ? 'idle' : 'walk';
      const animation: PlayerAnimation = p.anim.resolve(p.movement, now);
      out.push({ userId, x: pos.x, z: pos.z, rot: pos.rot, movement: p.movement, animation, seatId: p.seatId, ...(p.level ? { level: p.level } : {}), info: p.info, isSelf: false, reaction: p.anim.reaction(now), ...(p.away ? { away: true } : {}) });
    }
    return out;
  }
}
