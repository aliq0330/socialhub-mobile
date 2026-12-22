/**
 * What the player's body feels, as numbers for the picture: hits push the head away from where they came from and redden that side,
 * low health drains the colour and starts the heartbeat, explosions blind and shake, shots and kills punch. Pure (no React, no
 * three.js), so `node --test` covers it. Only the picture moves: aim and shots are never changed.
 */
export interface Feel {
  /** 0..1 each, for the finishing pass. */
  hurt: number;
  low: number;
  white: number;
  kill: number;
  /** Where the last hits came from on the screen (x right, y up), length 0..1. */
  dirX: number;
  dirY: number;
  /** Camera offsets: radians, and degrees of view. */
  pitch: number;
  yaw: number;
  roll: number;
  fov: number;
  /** 1 = everything heard, lower = dull after a close explosion. */
  hearing: number;
  /** `a` = direction of the damage seen from the view (0 in front, + left). */
  hit(damage: number, a: number): void;
  shot(weight: number): void;
  landed(speed: number): void;
  /** Returns true when it was close enough to ring in the ears. */
  explosion(distance: number, big: boolean): boolean;
  killed(headshot: boolean): void;
  /** Fresh life or a new round. */
  reset(): void;
  /** One frame; true when the heart beats now. */
  step(dt: number, time: number, hp: number, alive: boolean): boolean;
}

/** Health at which the heartbeat starts. */
export const LOW_HP = 35;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Moves a spring one frame in small steps (stable at 20 fps too): [x, v]. */
function spring(s: { x: number; v: number }, dt: number, k: number, c: number): void {
  const n = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += (-k * s.x - c * s.v) * h;
    s.x += s.v * h;
  }
}

export function createFeel(): Feel {
  const p = { x: 0, v: 0 };
  const y = { x: 0, v: 0 };
  const r = { x: 0, v: 0 };
  const z = { x: 0, v: 0 };
  let shake = 0;
  let beat = 0;
  const f: Feel = {
    hurt: 0,
    low: 0,
    white: 0,
    kill: 0,
    dirX: 0,
    dirY: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    fov: 0,
    hearing: 1,
    hit(damage, a) {
      const w = clamp(damage / 45, 0.25, 1);
      f.hurt = Math.min(1, f.hurt + 0.35 + w * 0.65);
      f.dirX = clamp(f.dirX * 0.4 - Math.sin(a) * 0.9, -1, 1);
      f.dirY = clamp(f.dirY * 0.4 + Math.cos(a) * 0.9, -1, 1);
      // Hit from the front: the head goes back; from a side: it tips away from the shot.
      p.v += Math.cos(a) * 0.55 * w;
      r.v += Math.sin(a) * -0.95 * w;
      y.v += Math.sin(a) * -0.3 * w;
      shake = Math.min(1, shake + 0.35 * w);
    },
    shot(weight) {
      z.v -= 16 * weight;
      shake = Math.min(1, shake + 0.09 * weight);
    },
    landed(speed) {
      const w = clamp(speed / 12, 0, 1);
      p.v -= 0.5 * w;
      shake = Math.min(1, shake + 0.35 * w);
    },
    explosion(distance, big) {
      const reach = big ? 70 : 24;
      const w = clamp(1 - distance / reach, 0, 1);
      if (w <= 0) return false;
      shake = Math.min(1, shake + w * w * 0.9 + 0.12);
      z.v += 34 * w * w;
      p.v += 0.5 * w * w;
      const near = clamp(1 - distance / (big ? 30 : 9), 0, 1);
      f.white = Math.max(f.white, near * 0.85, big ? w * 0.35 : 0);
      if (near <= 0.1) return false;
      f.hearing = Math.min(f.hearing, 1 - near * 0.8);
      return true;
    },
    killed(headshot) {
      f.kill = 1;
      z.v += headshot ? 20 : 13;
    },
    reset() {
      f.hurt = 0;
      f.white = 0;
      f.kill = 0;
      f.dirX = 0;
      f.dirY = 0;
      f.hearing = 1;
      shake = 0;
      for (const s of [p, y, r, z]) {
        s.x = 0;
        s.v = 0;
      }
    },
    step(dt, time, hp, alive) {
      f.hurt = Math.max(0, f.hurt - dt * (0.9 + f.hurt));
      f.white = Math.max(0, f.white - dt * (0.5 + f.white * 2.2));
      f.kill = Math.max(0, f.kill - dt * 2.6);
      const fade = Math.exp(-dt * 1.4);
      f.dirX *= fade;
      f.dirY *= fade;
      f.hearing = Math.min(1, f.hearing + dt * 0.28);
      const want = alive && hp > 0 && hp <= LOW_HP ? 0.35 + 0.65 * (1 - hp / LOW_HP) : 0;
      f.low += (want - f.low) * Math.min(1, dt * 3);
      spring(p, dt, 210, 17);
      spring(y, dt, 210, 17);
      spring(r, dt, 170, 14);
      spring(z, dt, 190, 19);
      shake = Math.max(0, shake - dt * 1.9);
      // Smooth trembling, not random jumps: it reads as weight, not as a bad frame rate.
      const s = shake * shake;
      f.pitch = clamp(p.x + s * 0.016 * (Math.sin(time * 61) + Math.sin(time * 97 + 1)), -0.09, 0.09);
      f.yaw = clamp(y.x + s * 0.016 * (Math.sin(time * 71 + 2) + Math.sin(time * 103)), -0.09, 0.09);
      f.roll = clamp(r.x + s * 0.012 * Math.sin(time * 47 + 4), -0.13, 0.13);
      f.fov = clamp(z.x, -5, 8);
      if (want <= 0) {
        beat = 0.15;
        return false;
      }
      beat -= dt;
      if (beat > 0) return false;
      beat = 1.05 - want * 0.35;
      return true;
    },
  };
  return f;
}
