import type { Box } from './map.ts';
import type { V3 } from './math.ts';
import { HALF_WIDTH, playerHeight } from './movement.ts';

/**
 * Hit detection. Bullets are rays tested against the map boxes (windows let them through and break) and against each player's hitboxes,
 * placed where that player was on the shooter's screen (lag compensation, room.ts keeps the history).
 */
export type HitGroup = 'head' | 'chest' | 'stomach' | 'legs';

export const GROUP_MULT: Record<HitGroup, number> = { head: 1, chest: 1, stomach: 1.25, legs: 0.75 };

export interface HitBox {
  min: [number, number, number];
  max: [number, number, number];
  group: HitGroup;
}

/** Hitboxes of a player standing at (x, y, z) with the given crouch amount. */
export function playerHitBoxes(x: number, y: number, z: number, crouch: number): HitBox[] {
  const h = playerHeight({ crouch });
  const headTop = y + h;
  const headBot = headTop - 0.3;
  const chestBot = headBot - 0.48;
  const legTop = y + h * 0.47;
  const w = HALF_WIDTH;
  return [
    { min: [x - 0.14, headBot, z - 0.14], max: [x + 0.14, headTop, z + 0.14], group: 'head' },
    { min: [x - w * 0.85, chestBot, z - w * 0.6], max: [x + w * 0.85, headBot, z + w * 0.6], group: 'chest' },
    { min: [x - w * 0.75, legTop, z - w * 0.55], max: [x + w * 0.75, chestBot, z + w * 0.55], group: 'stomach' },
    { min: [x - w * 0.7, y, z - w * 0.5], max: [x + w * 0.7, legTop, z + w * 0.5], group: 'legs' },
  ];
}

/** Distance along the ray (o + d*t, d normalised) to an axis-aligned box, or -1. */
export function rayBox(o: V3, d: V3, min: readonly number[], max: readonly number[], maxT: number): number {
  let t0 = 0;
  let t1 = maxT;
  for (let i = 0; i < 3; i++) {
    const oi = i === 0 ? o.x : i === 1 ? o.y : o.z;
    const di = i === 0 ? d.x : i === 1 ? d.y : d.z;
    const lo = min[i] as number;
    const hi = max[i] as number;
    if (Math.abs(di) < 1e-9) {
      if (oi < lo || oi > hi) return -1;
      continue;
    }
    let a = (lo - oi) / di;
    let b = (hi - oi) / di;
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
    }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return -1;
  }
  return t0;
}

export interface WorldHit {
  t: number;
  box: number;
  /** Surface normal of the face hit (axis-aligned). */
  n: [number, number, number];
}

/** Normal of the box face at point p. */
function faceNormal(p: V3, b: Box): [number, number, number] {
  const ds: [number, [number, number, number]][] = [
    [Math.abs(p.x - b.min[0]), [-1, 0, 0]],
    [Math.abs(p.x - b.max[0]), [1, 0, 0]],
    [Math.abs(p.y - b.min[1]), [0, -1, 0]],
    [Math.abs(p.y - b.max[1]), [0, 1, 0]],
    [Math.abs(p.z - b.min[2]), [0, 0, -1]],
    [Math.abs(p.z - b.max[2]), [0, 0, 1]],
  ];
  let best = ds[0] as [number, [number, number, number]];
  for (const c of ds) if (c[0] < best[0]) best = c;
  return best[1];
}

/**
 * First solid box along the ray. Windows in `brokenGlass` are already gone; other windows are collected in `glassHits` (bullets go
 * through glass).
 */
export function rayWorld(boxes: readonly Box[], o: V3, d: V3, maxT: number, brokenGlass: ReadonlySet<number>, glassHits?: number[]): WorldHit | null {
  let best: WorldHit | null = null;
  let bestT = maxT;
  const glass: { t: number; id: number }[] = [];
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i] as Box;
    const t = rayBox(o, d, b.min, b.max, bestT);
    if (t < 0) continue;
    if (b.glass !== undefined) {
      if (!brokenGlass.has(b.glass)) glass.push({ t, id: b.glass });
      continue;
    }
    if (t < bestT) {
      bestT = t;
      best = { t, box: i, n: [0, 0, 0] };
    }
  }
  if (best) {
    const b = boxes[best.box] as Box;
    best.n = faceNormal({ x: o.x + d.x * best.t, y: o.y + d.y * best.t, z: o.z + d.z * best.t }, b);
  }
  if (glassHits) for (const g of glass) if (g.t < bestT && !glassHits.includes(g.id)) glassHits.push(g.id);
  return best;
}

/** Is the straight line between two points free of solid boxes (glass counts as see-through)? */
export function lineOfSight(boxes: readonly Box[], a: V3, b: V3): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  const d = { x: dx / len, y: dy / len, z: dz / len };
  for (const box of boxes) {
    if (box.glass !== undefined) continue;
    if (rayBox(a, d, box.min, box.max, len) >= 0) return false;
  }
  return true;
}

/** Same as lineOfSight but a broken or intact window both let explosions through, and props count as cover. */
export const explosionClear = lineOfSight;

export interface Damage {
  health: number;
  armor: number;
}

/**
 * Health and armour lost from `raw` damage hitting `group`. Kevlar protects chest, stomach and arms; the helmet protects the head; legs
 * are never protected.
 */
export function applyArmor(raw: number, group: HitGroup, armorPen: number, armor: number, helmet: boolean): Damage {
  const protectedHit = armor > 0 && (group === 'chest' || group === 'stomach' || (group === 'head' && helmet));
  if (!protectedHit) return { health: Math.round(raw), armor: 0 };
  let health = raw * armorPen;
  let armorLoss = (raw - health) * 0.5;
  if (armorLoss > armor) {
    // Not enough armour left: the rest goes to health.
    health += (armorLoss - armor) * 2;
    armorLoss = armor;
  }
  return { health: Math.round(health), armor: Math.round(armorLoss) };
}

/** Uniform random direction inside a cone of half-angle `a` around (yaw, pitch); u1, u2 in [0, 1). */
export function spreadDir(yaw: number, pitch: number, a: number, u1: number, u2: number): V3 {
  const r = a * Math.sqrt(u1);
  const th = u2 * Math.PI * 2;
  const py = pitch + r * Math.sin(th);
  const yy = yaw + (r * Math.cos(th)) / Math.max(0.2, Math.cos(pitch));
  const cp = Math.cos(py);
  return { x: -Math.sin(yy) * cp, y: Math.sin(py), z: -Math.cos(yy) * cp };
}

export interface GrenadeState {
  id: number;
  kind: 'he' | 'smoke';
  owner: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds since thrown. */
  age: number;
  /** Smoke: set when the cloud starts (seconds of round time). */
  cloud: number;
  bounced: boolean;
  rest: boolean;
}

const G_RADIUS = 0.06;

function inside(boxes: readonly Box[], x: number, y: number, z: number, brokenGlass: ReadonlySet<number>): Box | null {
  for (const b of boxes) {
    if (b.glass !== undefined && brokenGlass.has(b.glass)) continue;
    if (x + G_RADIUS > b.min[0] && x - G_RADIUS < b.max[0] && y + G_RADIUS > b.min[1] && y - G_RADIUS < b.max[1] && z + G_RADIUS > b.min[2] && z - G_RADIUS < b.max[2]) return b;
  }
  return null;
}

/**
 * One physics step of a thrown grenade: gravity, then per-axis movement; hitting a box reverses that axis with energy loss. Returns
 * the glass id when the grenade broke a window, -1 otherwise.
 */
export function stepGrenade(g: GrenadeState, boxes: readonly Box[], dt: number, brokenGlass: ReadonlySet<number>): number {
  g.age += dt;
  if (g.rest) return -1;
  let broke = -1;
  g.vy -= 20 * dt;
  const sub = 3;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const axis of ['x', 'y', 'z'] as const) {
      const v = axis === 'x' ? g.vx : axis === 'y' ? g.vy : g.vz;
      if (v === 0) continue;
      const prev = g[axis];
      g[axis] = prev + v * h;
      const b = inside(boxes, g.x, g.y, g.z, brokenGlass);
      if (!b) continue;
      if (b.glass !== undefined) {
        // Windows break; the grenade keeps going, a bit slower.
        broke = b.glass;
        g.vx *= 0.7;
        g.vy *= 0.7;
        g.vz *= 0.7;
        continue;
      }
      g[axis] = prev;
      g.bounced = true;
      if (axis === 'x') g.vx = -g.vx * 0.45;
      else if (axis === 'z') g.vz = -g.vz * 0.45;
      else {
        g.vy = -g.vy * 0.35;
        // Ground friction.
        g.vx *= 0.75;
        g.vz *= 0.75;
        if (Math.abs(g.vy) < 1.2) g.vy = 0;
      }
    }
  }
  if (g.vy === 0 && Math.hypot(g.vx, g.vz) < 0.25 && inside(boxes, g.x, g.y - 0.05, g.z, brokenGlass)) {
    g.rest = true;
    g.vx = 0;
    g.vz = 0;
  }
  return broke;
}

/** HE damage to someone `d` metres from the blast (before armour): linear falloff to 0 at the radius. */
export function blastDamage(damage: number, radius: number, d: number): number {
  if (d >= radius) return 0;
  return damage * (1 - d / radius);
}

/** Bomb blast: kills inside `killR`, falls off to 0 at `maxR`. */
export const BOMB_BLAST = { killR: 12, maxR: 28, damage: 500 };

export function bombDamage(d: number): number {
  if (d <= BOMB_BLAST.killR) return BOMB_BLAST.damage;
  if (d >= BOMB_BLAST.maxR) return 0;
  return 130 * (1 - (d - BOMB_BLAST.killR) / (BOMB_BLAST.maxR - BOMB_BLAST.killR));
}
