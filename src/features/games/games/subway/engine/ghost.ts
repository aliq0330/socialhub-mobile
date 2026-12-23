/*
 * Ghosts of the other couriers in a race. Every phone sends a few poses of its rider now and then on the room's private
 * Broadcast topic `game:<room id>:ghost` and draws the others slightly in the past, between the two poses around that moment.
 * Ghosts are pictures only: no result is ever taken from them (results come from the server's replay of the input tape).
 * Pure TypeScript: encoding, validation on receive and interpolation are unit-tested.
 */

import { isRider, type RiderId } from './rules.ts';

/** One pose of a rider. `at` is seconds since the race start on the server clock, so every phone means the same moment. */
export interface GhostPose {
  at: number;
  /** Position, world metres. */
  p: [number, number, number];
  /** Orientation quaternion (x, y, z, w). */
  q: [number, number, number, number];
  /** The rider's own animation clock (run time), lean (steering) and air (0..1). */
  t: number;
  lean: number;
  air: number;
  /** The courier of the sender; the same for every pose of a packet. */
  rider?: RiderId;
}

export type GhostStatus = 'riding' | 'down' | 'finished' | 'out';

export interface GhostPacket {
  v: 1;
  /** Sender's user id; the receiver checks it is a rider of this race (never trusted for anything else). */
  u: string;
  st: GhostStatus;
  /** Flat poses: [at, px, py, pz, qx, qy, qz, qw, t, lean, air] per pose, oldest first. */
  s: number[];
  /** The courier the sender rides as (a picture only). */
  r?: RiderId;
}

export const POSE_FIELDS = 11;
/** Poses per second each phone records of its own rider. */
export const SAMPLE_HZ = 10;
/** Most poses in one packet. */
export const MAX_POSES = 24;
/** Positions outside this box are not on the course. */
const MAX_COORD = 5000;
const STATUSES: readonly GhostStatus[] = ['riding', 'down', 'finished', 'out'];

/**
 * How often a phone sends (ms). More riders means fewer sends each, so the room's total stays near 5 messages a second in,
 * which keeps a race well inside the free plan's Realtime limits (see docs/SUBWAY-GAME.md).
 */
export function ghostInterval(riders: number): number {
  return Math.max(700, Math.round(Math.max(1, riders) * 200));
}

/** How far in the past the others are drawn: one send interval plus the network. */
export function ghostDelay(riders: number): number {
  return (ghostInterval(riders) + 400) / 1000;
}

const r3 = (x: number): number => Math.round(x * 1000) / 1000;

export function encodePacket(user: string, status: GhostStatus, poses: readonly GhostPose[], rider?: RiderId): GhostPacket {
  const s: number[] = [];
  for (const g of poses.slice(-MAX_POSES)) s.push(r3(g.at), ...g.p.map(r3), ...g.q.map(r3), r3(g.t), r3(g.lean), r3(g.air));
  return { v: 1, u: user, st: status, s, ...(rider ? { r: rider } : null) };
}

/** A packet as it arrived from the network: anything malformed or out of range gives `null` (dropped, never drawn). */
export function decodePacket(raw: unknown, riders: readonly string[]): { user: string; status: GhostStatus; poses: GhostPose[] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Partial<GhostPacket>;
  if (m.v !== 1 || typeof m.u !== 'string' || !riders.includes(m.u) || !STATUSES.includes(m.st as GhostStatus)) return null;
  if (!Array.isArray(m.s) || m.s.length % POSE_FIELDS !== 0 || m.s.length > MAX_POSES * POSE_FIELDS) return null;
  const rider = isRider(m.r) ? m.r : undefined;
  const poses: GhostPose[] = [];
  for (let i = 0; i < m.s.length; i += POSE_FIELDS) {
    const f = m.s.slice(i, i + POSE_FIELDS);
    if (!f.every((x) => typeof x === 'number' && Number.isFinite(x))) return null;
    const [at, px, py, pz, qx, qy, qz, qw, t, lean, air] = f as number[];
    if (at! < -10 || at! > 600 || Math.abs(px!) > MAX_COORD || Math.abs(py!) > MAX_COORD || Math.abs(pz!) > MAX_COORD) return null;
    const qn = Math.hypot(qx!, qy!, qz!, qw!);
    if (qn < 0.5 || qn > 1.5 || t! < 0 || t! > 600 || Math.abs(lean!) > 1.5 || air! < -0.1 || air! > 1.5) return null;
    poses.push({ at: at!, p: [px!, py!, pz!], q: [qx! / qn, qy! / qn, qz! / qn, qw! / qn], t: t!, lean: lean!, air: air!, ...(rider ? { rider } : null) });
  }
  for (let i = 1; i < poses.length; i++) if (poses[i]!.at < poses[i - 1]!.at) return null;
  return { user: m.u, status: m.st as GhostStatus, poses };
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

function slerp(a: GhostPose['q'], b: GhostPose['q'], k: number): GhostPose['q'] {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb = dot < 0 ? (b.map((x) => -x) as GhostPose['q']) : b;
  dot = Math.abs(dot);
  if (dot > 0.9995) {
    const out = a.map((x, i) => lerp(x, bb[i]!, k)) as GhostPose['q'];
    const n = Math.hypot(...out);
    return out.map((x) => x / n) as GhostPose['q'];
  }
  const th = Math.acos(dot);
  const s = Math.sin(th);
  const wa = Math.sin((1 - k) * th) / s;
  const wb = Math.sin(k * th) / s;
  return a.map((x, i) => x * wa + bb[i]! * wb) as GhostPose['q'];
}

/** The poses of one other rider, kept for a few seconds; `at(time)` gives the pose at that race moment (or null). */
export class GhostTrack {
  poses: GhostPose[] = [];
  status: GhostStatus = 'riding';
  /** Server-clock race second of the last packet (to drop a rider who went quiet). */
  heard = -Infinity;

  add(status: GhostStatus, poses: readonly GhostPose[], now: number): void {
    this.status = status;
    this.heard = now;
    for (const p of poses) {
      const last = this.poses.at(-1);
      if (!last || p.at > last.at) this.poses.push(p);
    }
    const keep = now - 8;
    while (this.poses.length > 2 && this.poses[1]!.at < keep) this.poses.shift();
  }

  /** The pose at race second `time`, between the two recorded around it; null before the first, after a gap or when stale. */
  at(time: number): GhostPose | null {
    const list = this.poses;
    if (!list.length || time < list[0]!.at) return null;
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i]!;
      if (a.at > time) continue;
      const b = list[i + 1];
      if (!b) return time - a.at < 0.6 ? a : null;
      // A gap of more than a second is a crash and a respawn: the rider jumped, so do not glide between the two places.
      if (b.at - a.at > 1.05) return time - a.at < 0.25 ? a : null;
      const k = (time - a.at) / (b.at - a.at || 1);
      return {
        at: time,
        p: a.p.map((x, j) => lerp(x, b.p[j]!, k)) as GhostPose['p'],
        q: slerp(a.q, b.q, k),
        t: lerp(a.t, b.t, k),
        lean: lerp(a.lean, b.lean, k),
        air: lerp(a.air, b.air, k),
        ...(b.rider ? { rider: b.rider } : null),
      };
    }
    return null;
  }
}
