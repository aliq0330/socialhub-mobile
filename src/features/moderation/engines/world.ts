/**
 * The little world of the engine trial (docs/ENGINE-TRIAL.md): people who run and jump in the street of Dev Top, and a ball they push.
 * The same lines stand in `tools/engines/godot/world.gd`; whoever changes one changes the other (a test compares the numbers).
 */
export const HALF = 10;
export const SPEED = 7;
export const GRAVITY = 24;
export const JUMP = 8.5;
export const BALL = 2;
export const MOST = 32;
/** Idle, running, in the air. */
export type Clip = 0 | 1 | 2;
export interface Man { x: number; y: number; z: number; vy: number; yaw: number; gx: number; gz: number; wait: number; hop: number; clip: Clip; seed: number }
export interface World { men: Man[]; ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number } }
/** What the thumb says: a direction in the world (-1..1) and a jump. Null: the first one runs by itself, as the others do. */
export interface Steer { x: number; z: number; jump: boolean }

const random = (m: Man): number => { m.seed = (m.seed * 16807) % 2147483647; return m.seed / 2147483647; };
const goal = (m: Man): void => { m.gx = (random(m) * 2 - 1) * HALF; m.gz = (random(m) * 2 - 1) * HALF; };

export function createWorld(count: number): World {
  const men = Array.from({ length: count }, (_, i) => {
    const m: Man = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, gx: 0, gz: 0, wait: 0, hop: 0, clip: 0, seed: 1000 + i * 7919 };
    goal(m);
    m.x = m.gx; m.z = m.gz;
    goal(m);
    m.hop = 1 + random(m) * 4;
    return m;
  });
  // the first one stands in front of everybody
  if (men[0]) { men[0].x = 0; men[0].z = HALF; men[0].yaw = Math.PI; }
  return { men, ball: { x: 0, y: 8, z: 0, vx: 2, vy: 0, vz: 1 } };
}

export function stepWorld(w: World, dt: number, steer: Steer | null): void {
  const { men, ball } = w;
  for (let i = 0; i < men.length; i += 1) {
    const m = men[i]!;
    let dx = 0;
    let dz = 0;
    let jump = false;
    if (i === 0 && steer) {
      dx = steer.x; dz = steer.z; jump = steer.jump;
    } else {
      const ax = m.gx - m.x;
      const az = m.gz - m.z;
      const far = Math.sqrt(ax * ax + az * az);
      if (m.wait > 0) { m.wait -= dt; if (m.wait <= 0) goal(m); }
      else if (far < 1) m.wait = 0.2 + random(m) * 1.2;
      else { dx = ax / far; dz = az / far; }
      m.hop -= dt;
      if (m.hop <= 0) { jump = true; m.hop = 1.5 + random(m) * 4; }
    }
    const long = Math.sqrt(dx * dx + dz * dz);
    if (long > 1) { dx /= long; dz /= long; }
    m.x += dx * SPEED * dt;
    m.z += dz * SPEED * dt;
    if (long > 0.1) {
      let turn = Math.atan2(dx, dz) - m.yaw;
      turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      m.yaw += turn * Math.min(1, dt * 12);
    }
    if (jump && m.y <= 0) m.vy = JUMP;
    m.vy -= GRAVITY * dt;
    m.y += m.vy * dt;
    if (m.y <= 0) { m.y = 0; m.vy = 0; }
    m.clip = m.y > 0.05 ? 2 : long > 0.1 ? 1 : 0;
  }
  // nobody stands in somebody else
  for (let i = 0; i < men.length; i += 1) {
    const a = men[i]!;
    for (let j = i + 1; j < men.length; j += 1) {
      const b = men[j]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= 0.81 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const k = (0.9 - d) / d / 2;
      a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
    }
    a.x = Math.min(HALF, Math.max(-HALF, a.x));
    a.z = Math.min(HALF, Math.max(-HALF, a.z));
    const bx = ball.x - a.x;
    const by = ball.y - (a.y + 0.9);
    const bz = ball.z - a.z;
    const d = Math.sqrt(bx * bx + by * by + bz * bz);
    if (d < BALL + 0.6 && d > 0.01) { ball.vx += (bx / d) * 40 * dt; ball.vz += (bz / d) * 40 * dt; ball.vy += 30 * dt; }
  }
  ball.vy -= GRAVITY * dt;
  const drag = 1 - 0.5 * dt;
  ball.vx *= drag; ball.vz *= drag;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
  if (ball.y < BALL) { ball.y = BALL; ball.vy = Math.abs(ball.vy) * 0.72; }
  if (Math.abs(ball.x) > HALF) { ball.x = Math.sign(ball.x) * HALF; ball.vx = -ball.vx * 0.8; }
  if (Math.abs(ball.z) > HALF) { ball.z = Math.sign(ball.z) * HALF; ball.vz = -ball.vz * 0.8; }
}
