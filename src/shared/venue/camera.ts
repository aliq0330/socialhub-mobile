/**
 * Third-person follow camera. World coordinates are the engine's (x right, z forward, metres). The 3D scene uses
 * three coordinates (x, y up, -z), so world "forward" is three's default forward and nothing is mirrored: the same
 * `yaw` that rotates the 2D view rotates this camera, and the joystick maths works unchanged.
 */
export interface CameraRig {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  fov: number;
}

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.2;
/** The zoom a venue room opens with: far enough back that the venue fills the picture, not one's own back (2027-01-02). */
export const ROOM_ZOOM = 0.8;
/** Camera tilt (radians): positive lifts the camera and looks down at the player, negative lowers it. 0 is the default view. */
export const MIN_PITCH = -0.2;
export const MAX_PITCH = 0.7;
/** Radians per screen pixel dragged. Dragging sideways turns the view, dragging up or down tilts it. */
export const YAW_PER_PX = 0.008;
export const PITCH_PER_PX = 0.004;
const MIN_HEIGHT = 0.55;
/**
 * Depth range of the 3D camera. Many phones give the world view a 16-bit depth buffer, whose smallest step grows with the square of the distance and
 * shrinks with the near plane: at 0.1 m it is 3.4 cm at 15 m (clothes, hair and floor layers tore apart when zoomed out), at 0.4 m it is 8.6 mm.
 * So the near plane is 0.4 m while the camera keeps its distance and moves in only when a wall pushed the camera close to the player (`nearPlane`).
 */
export const CAMERA_NEAR = 0.4;
export const CAMERA_FAR = 170;
/** Free space kept between the camera and walls, ceilings and big solid pieces (metres): more than half the near plane is wide, so the picture never cuts into a wall. */
export const WALL_GAP = 0.5;
/** Nearer to the player than this the camera would sit inside their body: they are not drawn then. */
export const HIDE_SELF_WITHIN = 1.0;

export const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
export const clampPitch = (pitch: number): number => Math.min(MAX_PITCH, Math.max(MIN_PITCH, pitch));

/**
 * One finger dragged `dx`, `dy` pixels across the 3D view. Like looking around in a shooter: dragging right turns the camera right
 * (yaw increases, the scene slides left on the screen); dragging down lifts the camera (looks more from above).
 */
export function dragCamera(view: { yaw: number; pitch: number }, dx: number, dy: number): { yaw: number; pitch: number } {
  return { yaw: turnYaw(view.yaw, dx), pitch: tiltPitch(view.pitch, dy) };
}

export const turnYaw = (yaw: number, dx: number): number => yaw + dx * YAW_PER_PX;
export const tiltPitch = (pitch: number, dy: number): number => clampPitch(pitch + dy * PITCH_PER_PX);

/** Two fingers moved apart (`ratio` > 1) zoom in, together zoom out. `ratio` = new finger distance / previous finger distance. */
export function pinchZoom(zoom: number, ratio: number): number {
  return Number.isFinite(ratio) && ratio > 0 ? clampZoom(zoom * ratio) : zoom;
}

/** Converts engine ground coordinates to three.js (x, y, z). */
export function toScene(x: number, z: number, y = 0): { x: number; y: number; z: number } {
  return { x, y, z: -z };
}

/** Six numbers: minX, maxX, minY, maxY, minZ, maxZ in three.js axes (as the venue files write them). */
export type CameraBox = readonly [number, number, number, number, number, number];

/** What the camera has to respect in a venue. */
export interface CameraSpace {
  /** Inside of the room (an open-air venue: its grounds, with the sky as the ceiling). */
  room: CameraBox;
  /** Solid pieces big enough to hide the player: inner walls, stages, stands, upper floors. */
  solids: readonly CameraBox[];
  /** Height of the ground at an engine position. */
  ground?: (x: number, z: number) => number;
}

/** The engine's bounds as a camera space, for a venue whose own file is not there (yet). */
export function plainSpace(b: { minX: number; maxX: number; minZ: number; maxZ: number }, height: number, ground?: CameraSpace['ground']): CameraSpace {
  return { room: [b.minX, b.maxX, 0, height, -b.maxZ, -b.minZ], solids: [], ground };
}

export interface CameraOptions {
  /** The screen is wider than it is high. */
  landscape?: boolean;
  /** Height of the ground under the player. */
  ground?: number;
  /** 0 standing, 1 sitting (between them while one sits down): the camera comes down and closer, so the table is seen and not the ceiling over it. */
  sit?: number;
}

/** Vertical field of view: in landscape the picture is low and wide, so it takes a smaller angle to show the player at the same size. */
export const PORTRAIT_FOV = 62;
export const LANDSCAPE_FOV = 46;

/** Where the camera would like to be: behind the player on its orbit. `pitch` (default 0) lifts or lowers it. `fitCamera` then keeps it inside the venue. */
export function computeCamera(self: { x: number; z: number }, yaw: number, zoom: number, pitch = 0, options: CameraOptions = {}): CameraRig {
  const k = clampZoom(zoom);
  const y0 = options.ground ?? 0;
  const sit = options.sit ?? 0;
  const dist = ((options.landscape ? 5.4 : 5.2) * (1 - 0.22 * sit)) / k;
  const height = Math.max(MIN_HEIGHT, ((options.landscape ? 2.55 : 2.9) - (options.landscape ? 0.2 : 0.4) * sit) / Math.sqrt(k) + clampPitch(pitch) * dist * 1.25);
  const ahead = 1.4 - 0.5 * sit;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const cx = self.x - fx * dist;
  const cz = self.z - fz * dist;
  return {
    position: toScene(cx, cz, y0 + height),
    // portrait: the player stands a little below the middle, so the venue fills the picture and not its floor
    target: toScene(self.x + fx * ahead, self.z + fz * ahead, y0 + (options.landscape ? 1.1 - 0.15 * sit : 1.55 - 0.45 * sit)),
    fov: options.landscape ? LANDSCAPE_FOV : PORTRAIT_FOV,
  };
}

/** The point the camera must always be able to see: the player's head, standing and sitting. */
const HEAD = 1.5;
const HEAD_SITTING = 1.2;
export const headHeight = (sit = 0): number => HEAD + (HEAD_SITTING - HEAD) * sit;

/** How far along the line from `p` to `q` (0..1) a box, grown by `gap`, is met; 1 when it is not in the way. */
function meets(p: readonly number[], q: readonly number[], b: CameraBox, gap: number): number {
  // a player who stands right beside the piece: the gap shrinks to what is there, so the line still starts outside it
  let clear = -Infinity;
  for (let a = 0; a < 3; a += 1) clear = Math.max(clear, b[a * 2]! - p[a]!, p[a]! - b[a * 2 + 1]!);
  if (clear <= 0) return 1; // the head itself is inside: a low bench or a rail someone sits on
  const g = Math.min(gap, clear * 0.9);
  let t0 = 0;
  let t1 = 1;
  for (let a = 0; a < 3; a += 1) {
    const d = q[a]! - p[a]!;
    const lo = b[a * 2]! - g;
    const hi = b[a * 2 + 1]! + g;
    if (Math.abs(d) < 1e-9) {
      if (p[a]! < lo || p[a]! > hi) return 1;
      continue;
    }
    const u = (lo - p[a]!) / d;
    const v = (hi - p[a]!) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return 1;
  }
  return t0;
}

export interface FittedCamera {
  position: { x: number; y: number; z: number };
  /** Metres from the player's head. */
  distance: number;
  /** How much of the wished distance a wall took away: 0 none, towards 1 nearly all of it. */
  squeezed: number;
}

/** A camera squeezed against a wall climbs until it is this far from the head (metres), but only so much over it: from higher up people look like dwarfs and the venue is all floor. */
const CLIMB_TO = 2.3;
const CLIMB_MOST = 1.15;
/** How much wider the lens may open (degrees) when there is no room to step back. */
const WIDER = 18;

/** The angle of view for a camera this much squeezed: what the wall takes away in distance a wider lens gives back. */
export function lensFor(fov: number, squeezed: number): number {
  const k = Math.min(1, Math.max(0, squeezed) / 0.65);
  return fov + WIDER * k * k * (3 - 2 * k);
}

/**
 * Keeps the camera inside the venue: never behind a wall, above a ceiling, under a raised floor or inside a big solid piece, and always with a free line to the
 * player's head. A wall in the way brings the camera nearer. Under a low ceiling the camera keeps its tilt and comes nearer instead of going flat.
 * With a wall right behind the player the camera climbs towards the ceiling (`CLIMB_TO`), so nobody looks at the back of their own head.
 * `reach` (metres) is the longest distance allowed now: the renderer lets it grow slowly, so the camera glides back after a wall.
 */
export function fitCamera(self: { x: number; z: number }, rig: CameraRig, space: CameraSpace, groundAtSelf = 0, reach = Infinity, sit = 0): FittedCamera {
  const [x0, x1, y0, y1, z0, z1] = space.room;
  const into = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
  const g = WALL_GAP;
  const head = [into(self.x, x0 + g, x1 - g), into(groundAtSelf + headHeight(sit), y0 + g, y1 - g), into(-self.z, z0 + g, z1 - g)];
  const want = [rig.position.x, rig.position.y, rig.position.z];

  // the ceiling: same tilt, shorter arm
  const top = y1 - g;
  if (want[1]! > top) {
    const arm = Math.hypot(want[0]! - head[0]!, want[2]! - head[2]!);
    const keep = Math.max(Math.min(arm, 2.4), (arm * (top - head[1]!)) / (want[1]! - head[1]!));
    const k = arm > 0 ? keep / arm : 1;
    want[0] = head[0]! + (want[0]! - head[0]!) * k;
    want[2] = head[2]! + (want[2]! - head[2]!) * k;
    want[1] = top;
  }

  // the outer walls
  let t = 1;
  for (let a = 0; a < 3; a += 1) {
    const d = want[a]! - head[a]!;
    if (Math.abs(d) < 1e-9) continue;
    const limit = d > 0 ? space.room[a * 2 + 1]! - g : space.room[a * 2]! + (a === 1 ? MIN_HEIGHT - 0.15 : g);
    t = Math.min(t, Math.max(0, (limit - head[a]!) / d));
  }
  for (const b of space.solids) t = Math.min(t, meets(head, want, b, g));
  const full = Math.hypot(want[0]! - head[0]!, want[1]! - head[1]!, want[2]! - head[2]!);
  let at = head.map((v, a) => v + (want[a]! - v) * t);
  let distance = full * t;
  // no room to step back: up instead, looking over the head into the room
  const goal = Math.min(full, CLIMB_TO);
  if (distance < goal && Math.min(top, head[1]! + CLIMB_MOST) > at[1]!) {
    const flat = Math.hypot(at[0]! - head[0]!, at[2]! - head[2]!);
    const up = [at[0]!, Math.min(top, head[1]! + Math.min(CLIMB_MOST, Math.sqrt(Math.max(0, goal * goal - flat * flat)))), at[2]!];
    let free = 1;
    for (const b of space.solids) free = Math.min(free, meets(head, up, b, g));
    const far = Math.hypot(up[0]! - head[0]!, up[1]! - head[1]!, up[2]! - head[2]!) * free;
    if (far > distance) [at, distance] = [head.map((v, a) => v + (up[a]! - v) * free), far];
  }
  if (distance > reach) {
    const k = reach / distance;
    [at, distance] = [head.map((v, a) => v + (at[a]! - v) * k), reach];
  }
  // steps and stands: not into the floor behind the player
  const floor = space.ground ? space.ground(at[0]!, -at[2]!) + 0.4 : 0;
  if (at[1]! < floor) at[1] = Math.min(floor, top);
  return { position: { x: at[0]!, y: at[1]!, z: at[2]! }, distance, squeezed: full > 0 ? 1 - distance / full : 0 };
}

/** What a camera of somebody seated is worth having: this far away the player, the table and the room behind it are in the picture. */
const SEAT_VIEW = 3.2;
/** Turns tried from straight behind the chair, to both sides (radians). */
const SEAT_TURNS = [0, 0.35, 0.7, 1.05, 1.4, 1.8, 2.2, 2.7];

/**
 * Where to look from when somebody sits down at `rot`: over their shoulder at the table, turned aside as little as needed to have room for the camera. A chair with its back
 * to a wall is seen from the side of the table instead of from inside the head. `now` is the present yaw: of two sides that are as good the nearer one is taken.
 */
export function seatYaw(self: { x: number; z: number }, rot: number, space: CameraSpace, options: CameraOptions = {}, now = rot): number {
  let best = rot;
  let value = -Infinity;
  for (const turn of SEAT_TURNS) {
    for (const yaw of turn ? [rot + turn, rot - turn] : [rot]) {
      const free = fitCamera(self, computeCamera(self, yaw, 1, 0, { ...options, sit: 1 }), space, options.ground ?? 0, Infinity, 1).distance;
      const away = Math.abs(Math.atan2(Math.sin(yaw - now), Math.cos(yaw - now)));
      const v = Math.min(free, SEAT_VIEW) - 0.45 * turn - 0.06 * away;
      if (v > value + 1e-6) [best, value] = [yaw, v];
    }
  }
  return best;
}

/** Near plane for a camera this far from the player: close to a wall it moves in with the camera. */
export const nearPlane = (distance: number): number => Math.min(CAMERA_NEAR, Math.max(0.1, distance * 0.2));

/** Next allowed distance: at once shorter, gently longer (`dt` seconds since the last picture). */
export function easeReach(reach: number, free: number, dt: number): number {
  return free <= reach ? free : reach + (free - reach) * (1 - Math.exp(-dt * 4.5));
}

/** A jump longer than this (metres) is another place, not a step: the camera is there at once. */
const SNAP = 1.5;

/**
 * What takes the trembling out of a follow camera: the place it follows and the finger's turn, tilt and zoom are each reached within a few pictures, by time and not by
 * picture. Steps of a stair, a phone that answers a finger unevenly and a clock in whole milliseconds are no longer seen.
 */
export class FollowEase {
  x = 0;
  z = 0;
  ground = 0;
  yaw = 0;
  pitch = 0;
  zoom = 1;
  private fresh = true;

  step(at: { x: number; z: number }, ground: number, view: { yaw: number; pitch: number; zoom: number }, dt: number): this {
    const walk = this.fresh || Math.hypot(at.x - this.x, at.z - this.z) > SNAP ? 1 : 1 - Math.exp(-dt * 14);
    this.x += (at.x - this.x) * walk;
    this.z += (at.z - this.z) * walk;
    this.ground += (ground - this.ground) * (walk === 1 ? 1 : 1 - Math.exp(-dt * 9));
    const turn = this.fresh ? 1 : 1 - Math.exp(-dt * 26);
    // the short way round, or a reset after three turns would spin three times
    this.yaw += Math.round((view.yaw - this.yaw) / (Math.PI * 2)) * Math.PI * 2;
    this.yaw += (view.yaw - this.yaw) * turn;
    this.pitch += (view.pitch - this.pitch) * turn;
    this.zoom += (view.zoom - this.zoom) * turn;
    this.fresh = false;
    return this;
  }

  /** Somewhere else altogether (another venue): begin there. */
  reset(): void {
    this.fresh = true;
  }
}

/** Is something solid between the camera and a point? Words on the walls are not shown through other walls. Three.js axes. */
export function hiddenBehind(eye: { x: number; y: number; z: number }, at: { x: number; y: number; z: number }, solids: readonly CameraBox[]): boolean {
  return solids.some((b) => meets([eye.x, eye.y, eye.z], [at.x, at.y, at.z], b, 0) < 0.97);
}

/** Level of detail: the nearest few avatars get the full figure, the rest a simple one. */
export const FULL_DETAIL_COUNT = 8;
export const FULL_DETAIL_RANGE = 14;

/** `count` / `range` come from the quality profile (quality.ts); the defaults are the MEDIUM profile. */
export function chooseDetail(distances: ReadonlyMap<string, number>, count = FULL_DETAIL_COUNT, range = FULL_DETAIL_RANGE): Set<string> {
  const near = [...distances.entries()].filter(([, d]) => d <= range).sort((a, b) => a[1] - b[1]);
  return new Set(near.slice(0, count).map(([id]) => id));
}
