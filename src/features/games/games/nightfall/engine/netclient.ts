import type { Box } from './map.ts';
import { lerp, lerpAngle } from './math.ts';
import type { MoveLimits, MoveState } from './movement.ts';
import { TICK_HZ, newMoveState, quantizeMove, stepMove } from './movement.ts';
import type { CmdWithTime, MeState, WirePlayer } from './protocol.ts';

/**
 * Client side of the network model (pure, no sockets): the server clock estimate, prediction of the local player with reconciliation,
 * and interpolation of everyone else ~100 ms in the past. The renderer only reads from here.
 */

/** Estimates the server tick from snapshot arrival times (smoothed; jumps only on big drift). */
export class ServerClock {
  private offset = 0;
  private has = false;

  /** `nowMs` = local monotonic time of arrival. */
  onSnapshot(tick: number, nowMs: number): void {
    const est = tick - (nowMs / 1000) * TICK_HZ;
    if (!this.has || Math.abs(est - this.offset) > 6) {
      this.offset = est;
      this.has = true;
      return;
    }
    // Snapshots arrive late, never early: lean toward the earliest-looking (largest) estimate, slowly forget.
    this.offset = est > this.offset ? this.offset + (est - this.offset) * 0.25 : this.offset + (est - this.offset) * 0.02;
  }

  ready(): boolean {
    return this.has;
  }

  /** Server tick (fractional) now. */
  tick(nowMs: number): number {
    return (nowMs / 1000) * TICK_HZ + this.offset;
  }
}

/** Interpolation delay in ticks (3 ticks = 100 ms at 30 Hz). */
/** Prediction errors below this (metres) are rounding, not mispredictions. */
export const CORRECTION_EPS = 0.02;

export const INTERP_TICKS = 3;

export interface RemoteSample {
  tick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouch: number;
  flags: number;
  held: number;
  hp: number;
}

export interface RemoteView extends RemoteSample {
  /** Horizontal velocity for animation (m/s). */
  vx: number;
  vz: number;
  /** Ticks since this player was last in a snapshot (hidden enemies fade out). */
  stale: number;
}

/** Keeps recent snapshots of every other player and samples them at the render tick. */
export class Interpolator {
  private readonly buf = new Map<number, RemoteSample[]>();

  push(tick: number, players: WirePlayer[]): void {
    for (const w of players) {
      const s: RemoteSample = { tick, x: w[1], y: w[2], z: w[3], yaw: w[4], pitch: w[5], crouch: w[6], flags: w[7], held: w[8], hp: w[9] };
      const list = this.buf.get(w[0]) ?? [];
      const last = list.at(-1);
      // A jump of more than 4 m between snapshots is a teleport (respawn): no sliding across the map.
      if (last && Math.hypot(last.x - s.x, last.z - s.z) > 4) list.length = 0;
      list.push(s);
      if (list.length > 20) list.shift();
      this.buf.set(w[0], list);
    }
  }

  forget(id: number): void {
    this.buf.delete(id);
  }

  clear(): void {
    this.buf.clear();
  }

  ids(): number[] {
    return [...this.buf.keys()];
  }

  /** State of player `id` at render tick `rt`, or null when we know nothing recent. */
  sample(id: number, rt: number, latestTick: number): RemoteView | null {
    const list = this.buf.get(id);
    const last = list?.at(-1);
    if (!list || !last) return null;
    const stale = latestTick - last.tick;
    let a = list[0] as RemoteSample;
    let b = last;
    for (let i = list.length - 1; i > 0; i--) {
      const hi = list[i] as RemoteSample;
      const lo = list[i - 1] as RemoteSample;
      if (rt >= lo.tick && rt <= hi.tick) {
        a = lo;
        b = hi;
        break;
      }
    }
    if (rt >= last.tick) {
      a = list.at(-2) ?? last;
      b = last;
    }
    const span = Math.max(1, b.tick - a.tick);
    // Up to 2 ticks of extrapolation when packets are late, then hold.
    const t = Math.max(0, Math.min((rt - a.tick) / span, 1 + 2 / span));
    const vx = ((b.x - a.x) / span) * TICK_HZ;
    const vz = ((b.z - a.z) / span) * TICK_HZ;
    return {
      tick: rt,
      x: lerp(a.x, b.x, t),
      y: lerp(a.y, b.y, Math.min(1, t)),
      z: lerp(a.z, b.z, t),
      yaw: lerpAngle(a.yaw, b.yaw, Math.min(1, t)),
      pitch: lerp(a.pitch, b.pitch, Math.min(1, t)),
      crouch: lerp(a.crouch, b.crouch, Math.min(1, t)),
      flags: t < 0.5 ? a.flags : b.flags,
      held: b.held,
      hp: b.hp,
      vx: a === b ? 0 : vx,
      vz: a === b ? 0 : vz,
      stale,
    };
  }
}

/**
 * Predicts the local player: every command is applied at once locally and kept until the server acknowledges it. On each snapshot
 * the server's state replaces ours and the unacknowledged commands are replayed. The visible correction is smoothed (`smooth`).
 */
export class Predictor {
  state: MoveState = newMoveState(0, 0, 0, 0);
  private pending: CmdWithTime[] = [];
  /** Visual offset left from the last correction; decays to 0. */
  readonly smooth = { x: 0, y: 0, z: 0 };
  corrections = 0;
  maxCorrection = 0;

  reset(x: number, y: number, z: number, yaw: number): void {
    this.state = newMoveState(x, y, z, yaw);
    this.pending = [];
    this.smooth.x = this.smooth.y = this.smooth.z = 0;
  }

  apply(cmd: CmdWithTime, boxes: readonly Box[], limits: MoveLimits): void {
    stepMove(this.state, cmd, boxes, limits);
    quantizeMove(this.state);
    this.pending.push(cmd);
    if (this.pending.length > 120) this.pending.shift();
  }

  pendingCount(): number {
    return this.pending.length;
  }

  reconcile(ack: number, me: MeState, boxes: readonly Box[], limits: MoveLimits): void {
    while (this.pending.length && (this.pending[0] as CmdWithTime).seq <= ack) this.pending.shift();
    const before = { x: this.state.x, y: this.state.y, z: this.state.z };
    const [x, y, z, vx, vy, vz, g, c, air] = me.mv;
    const s = this.state;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.onGround = g === 1;
    s.crouch = c;
    s.air = air;
    for (const cmd of this.pending) {
      stepMove(s, cmd, boxes, limits);
      quantizeMove(s);
    }
    const dx = before.x - s.x;
    const dy = before.y - s.y;
    const dz = before.z - s.z;
    const err = Math.hypot(dx, dy, dz);
    if (err > 3) {
      // Teleport (new round, respawn): snap.
      this.smooth.x = this.smooth.y = this.smooth.z = 0;
    } else if (err > 0) {
      this.smooth.x += dx;
      this.smooth.y += dy;
      this.smooth.z += dz;
      // The server sends positions rounded to millimetres; only a real disagreement (over 2 cm) counts as a correction.
      if (err > CORRECTION_EPS) {
        this.corrections++;
        this.maxCorrection = Math.max(this.maxCorrection, err);
      }
    }
  }

  /** Decays the visual correction; call once per rendered frame. */
  decay(dt: number): void {
    const k = Math.exp(-dt * 12);
    this.smooth.x *= k;
    this.smooth.y *= k;
    this.smooth.z *= k;
  }
}
