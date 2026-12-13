import { GHOST_HZ } from './config.ts';
import { wrapAngle } from './math.ts';
import { VEHICLES } from './vehicles.ts';

/**
 * Ghosts of a multiplayer race (owner's decision: the other drivers are ghosts, docs/RACING-GAME.md §3). Every phone sends its
 * own car GHOST_HZ times a second on the room's private topic `game:<room id>:ghost`; the others draw it a little in the past,
 * interpolated with position AND velocity (cubic Hermite), so 5 messages a second still give a smooth car.
 * A ghost is a picture: it never touches the physics (no contact) and never decides a result (the server's replay does).
 * Everything received is validated here; a bad packet is dropped.
 */

export type GhostStatus = 'driving' | 'finished' | 'out';

export interface GhostPose {
  /** Race time of the pose (s since the green light; negative on the grid). */
  t: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  /** Distance driven forward along the race (m, laps included): the live order between ghosts. */
  d: number;
  lap: number;
}

/** What travels on the topic (short keys, rounded numbers: about 120 bytes). */
export interface GhostPacket {
  u: string;
  c: string;
  p: number;
  s: GhostStatus;
  q: number[];
}

export interface GhostCar {
  id: string;
  vehicleId: string;
  paint: number;
  status: GhostStatus;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  d: number;
  lap: number;
  /** Race seconds since this driver's last message (how stale the picture is). */
  age: number;
}

/** Ghosts are drawn this far in the past, so two or three messages are always there to interpolate between. */
export const GHOST_DELAY_S = 2.4 / GHOST_HZ;
export const GHOST_INTERVAL_MS = Math.round(1000 / GHOST_HZ);

const STATUSES: readonly GhostStatus[] = ['driving', 'finished', 'out'];
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function encodeGhost(user: string, vehicleId: string, paint: number, status: GhostStatus, pose: GhostPose): GhostPacket {
  return { u: user, c: vehicleId, p: paint, s: status, q: [r3(pose.t), r2(pose.x), r2(pose.y), r2(pose.z), r3(wrapAngle(pose.heading)), r2(pose.vx), r2(pose.vz), r2(pose.d), pose.lap] };
}

const finite = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** The packet as a pose of a known other driver, or null (unknown sender, bad car, numbers out of range). */
export function decodeGhost(raw: unknown, allowed: readonly string[]): { user: string; vehicleId: string; paint: number; status: GhostStatus; pose: GhostPose } | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<GhostPacket>;
  if (typeof p.u !== 'string' || !allowed.includes(p.u)) return null;
  if (typeof p.c !== 'string' || !VEHICLES.some((v) => v.id === p.c)) return null;
  if (!finite(p.p, 0, 63) || !Number.isInteger(p.p)) return null;
  if (!STATUSES.includes(p.s as GhostStatus)) return null;
  const q = p.q;
  if (!Array.isArray(q) || q.length !== 9) return null;
  const [t, x, y, z, h, vx, vz, d, lap] = q as unknown[];
  if (!finite(t, -30, 900) || !finite(x, -5000, 5000) || !finite(y, -200, 400) || !finite(z, -5000, 5000) || !finite(h, -4, 4)) return null;
  if (!finite(vx, -150, 150) || !finite(vz, -150, 150) || !finite(d, -1000, 100000) || !finite(lap, 0, 6)) return null;
  return { user: p.u, vehicleId: p.c, paint: p.p, status: p.s as GhostStatus, pose: { t, x, y, z, heading: h, vx, vz, d, lap } };
}

/** The poses of one other driver, in race-time order, and where the car was at any race time between them. */
export class GhostTrack {
  private poses: GhostPose[] = [];
  vehicleId = VEHICLES[0]!.id;
  paint = 0;
  status: GhostStatus = 'driving';

  add(pose: GhostPose, vehicleId: string, paint: number, status: GhostStatus): void {
    this.vehicleId = vehicleId;
    this.paint = paint;
    this.status = status;
    const last = this.poses[this.poses.length - 1];
    if (last && pose.t <= last.t) return; // late or repeated packet
    this.poses.push(pose);
    if (this.poses.length > 24) this.poses.splice(0, this.poses.length - 24);
  }

  latest(): GhostPose | null {
    return this.poses[this.poses.length - 1] ?? null;
  }

  /** The car at race time `t`: interpolated between two poses, held at the ends (no guessing far ahead). */
  at(t: number): GhostPose | null {
    const ps = this.poses;
    if (!ps.length) return null;
    if (t <= ps[0]!.t) return ps[0]!;
    const last = ps[ps.length - 1]!;
    if (t >= last.t) {
      // A short glide past the last pose (packet late), then stop.
      const k = Math.min(t - last.t, 0.25);
      return { ...last, x: last.x + last.vx * k, z: last.z + last.vz * k };
    }
    let i = ps.length - 2;
    while (i > 0 && ps[i]!.t > t) i--;
    const a = ps[i]!,
      b = ps[i + 1]!;
    const span = b.t - a.t;
    const u = span > 0 ? (t - a.t) / span : 1;
    const u2 = u * u,
      u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1,
      h10 = u3 - 2 * u2 + u,
      h01 = -2 * u3 + 3 * u2,
      h11 = u3 - u2;
    // A gap that is too long (lost packets, a respawn) is crossed in a straight line instead of a curve.
    const curve = span < 1 && Math.hypot(b.x - a.x, b.z - a.z) < 80;
    const lerp = (p: number, q: number) => p + (q - p) * u;
    return {
      t,
      x: curve ? h00 * a.x + h10 * span * a.vx + h01 * b.x + h11 * span * b.vx : lerp(a.x, b.x),
      z: curve ? h00 * a.z + h10 * span * a.vz + h01 * b.z + h11 * span * b.vz : lerp(a.z, b.z),
      y: lerp(a.y, b.y),
      heading: a.heading + wrapAngle(b.heading - a.heading) * u,
      vx: lerp(a.vx, b.vx),
      vz: lerp(a.vz, b.vz),
      d: lerp(a.d, b.d),
      lap: u < 0.5 ? a.lap : b.lap,
    };
  }
}

/** The ghosts to draw at race time `t` (each `GHOST_DELAY_S` in the past). */
export function ghostCars(tracks: ReadonlyMap<string, GhostTrack>, t: number): GhostCar[] {
  const out: GhostCar[] = [];
  for (const [id, track] of tracks) {
    const p = track.at(t - GHOST_DELAY_S);
    if (!p) continue;
    const age = Math.max(0, t - track.latest()!.t);
    out.push({ id, vehicleId: track.vehicleId, paint: track.paint, status: track.status, x: p.x, y: p.y, z: p.z, heading: p.heading, speed: Math.hypot(p.vx, p.vz), d: p.d, lap: p.lap, age });
  }
  return out;
}

/**
 * My live place among the ghosts by distance driven (a hint only; the server decides the real order from verified times).
 * A ghost is drawn GHOST_DELAY_S in the past, so its distance is carried forward by its speed for the comparison.
 */
export function livePlace(myDistance: number, iFinished: boolean, ghosts: readonly GhostCar[]): number {
  if (iFinished) return 1 + ghosts.filter((g) => g.status === 'finished').length;
  return 1 + ghosts.filter((g) => g.status === 'finished' || (g.status === 'driving' && g.d + g.speed * GHOST_DELAY_S > myDistance)).length;
}
