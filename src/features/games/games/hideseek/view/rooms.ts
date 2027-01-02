import type { World } from '../engine/world.ts';

/** A door: where it is, the rooms on both sides. */
interface Gap { ax: number; az: number; bx: number; bz: number; one: string; two: string }
/** The doors of every room of a place, worked out once. */
const KNOWN = new WeakMap<World, ReadonlyMap<string, readonly Gap[]>>();
function doorsOf(w: World): ReadonlyMap<string, readonly Gap[]> {
  let doors = KNOWN.get(w);
  if (doors) return doors;
  const gaps = w.lines.flatMap((l) => l.open.map(([a, b]): Gap => {
    const m = (a + b) / 2;
    return l.across ? { ax: a, az: l.at, bx: b, bz: l.at, one: w.roomAt(m, l.at - 0.5), two: w.roomAt(m, l.at + 0.5) } : { ax: l.at, az: a, bx: l.at, bz: b, one: w.roomAt(l.at - 0.5, m), two: w.roomAt(l.at + 0.5, m) };
  }));
  doors = new Map([...new Set(gaps.flatMap((g) => [g.one, g.two]))].map((id) => [id, gaps.filter((g) => g.one === id || g.two === id)]));
  KNOWN.set(w, doors);
  return doors;
}
const turn = (a: number): number => { const d = a % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
/** From where one looks, in which direction, and of every room in the picture the part of the view (angles from the middle) in which it can be seen. */
export interface InView { w: World; x: number; z: number; yaw: number; parts: ReadonlyMap<string, readonly [lo: number, hi: number]> }
/** Rooms that can be in a picture taken from x/z in the direction `yaw`, `half` of it to each side: from room to room through the doors that lie in what is left of the view. */
export function roomsInView(w: World, x: number, z: number, yaw: number, half: number): InView {
  const DOORS = doorsOf(w);
  const start = w.roomAt(x, z);
  const seen = new Map<string, [number, number]>();
  if (!start) return { w, x, z, yaw, parts: new Map(w.rooms.map((r) => [r.id, [-half, half]])) };
  /** Every door as seen from here: worked out once, however many ways lead to it. */
  const looks = new Map<Gap, { inside: boolean; a: number; b: number }>();
  const look = (g: Gap) => {
    let v = looks.get(g);
    if (v) return v;
    const cx = Math.max(Math.min(g.ax, g.bx), Math.min(Math.max(g.ax, g.bx), x)), cz = Math.max(Math.min(g.az, g.bz), Math.min(Math.max(g.az, g.bz), z));
    const middle = turn(Math.atan2((g.ax + g.bx) / 2 - x, (g.az + g.bz) / 2 - z) - yaw);
    const p = turn(Math.atan2(g.ax - x, g.az - z) - yaw - middle), q = turn(Math.atan2(g.bx - x, g.bz - z) - yaw - middle);
    // standing in the door: everything beyond may be in the picture
    v = { inside: Math.hypot(cx - x, cz - z) < 0.7, a: middle + Math.min(p, q) - 0.05, b: middle + Math.max(p, q) + 0.05 };
    looks.set(g, v);
    return v;
  };
  /** What was looked through already: the same part of a room again, with no more doors to go, shows nothing new. */
  const done = new Map<string, number[]>();
  const walk = (room: string, lo: number, hi: number, from: Gap | null, deep: number): void => {
    let been = done.get(room);
    if (!been) done.set(room, (been = []));
    for (let i = 0; i < been.length; i += 3) if (been[i]! <= lo && been[i + 1]! >= hi && been[i + 2]! <= deep) return;
    been.push(lo, hi, deep);
    const was = seen.get(room);
    if (was) { was[0] = Math.min(was[0], lo); was[1] = Math.max(was[1], hi); } else seen.set(room, [lo, hi]);
    if (deep > 7) return;
    for (const g of DOORS.get(room) ?? []) {
      if (g === from) continue;
      const next = g.one === room ? g.two : g.one;
      const v = look(g);
      if (v.inside) { walk(next, lo, hi, g, deep + 1); continue; }
      const l = Math.max(lo, v.a), h = Math.min(hi, v.b);
      if (l < h) walk(next, l, h, g, deep + 1);
    }
  };
  walk(start, -half, half, null, 0);
  return { w, x, z, yaw, parts: seen };
}
/** Can something `wide` metres round at x/z be in that picture? */
export function inView(v: InView, x: number, z: number, wide: number): boolean {
  const d = Math.hypot(x - v.x, z - v.z);
  if (d < wide + 0.5) return true;
  const a = turn(Math.atan2(x - v.x, z - v.z) - v.yaw);
  const more = Math.asin(Math.min(1, wide / d)) + 0.02;
  // standing in a door it belongs to both rooms
  for (const room of new Set([v.w.roomAt(x, z), v.w.roomAt(x + wide, z), v.w.roomAt(x - wide, z), v.w.roomAt(x, z + wide), v.w.roomAt(x, z - wide)])) {
    const p = v.parts.get(room);
    if (p && a > p[0] - more && a < p[1] + more) return true;
  }
  return false;
}
