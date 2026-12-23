import { seeded } from '../../../referee/playout.ts';

/** Where stones come to lie in a hollow: each one is put on the lowest free place, as if dropped. Pure. */
export interface Bowl { rx: number; rz: number; depth: number }
export interface Spot { x: number; y: number; z: number; spin: number; tipX: number; tipZ: number }
export const STONE = 0.115;
/** Stones are flat: how high one lies on another. */
export const FLAT = 0.7;

const floorAt = (b: Bowl, x: number, z: number): number => -b.depth * Math.sqrt(Math.max(0, 1 - (x / b.rx) ** 2 - (z / b.rz) ** 2));

export function pile(b: Bowl, count: number, seed: number): Spot[] {
  const rand = seeded(seed);
  const out: Spot[] = [];
  for (let i = 0; i < count; i += 1) {
    let best: Spot | null = null;
    for (let k = 0; k < 60; k += 1) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.8;
      const x = Math.cos(a) * r * (b.rx - STONE * 0.5);
      const z = Math.sin(a) * r * (b.rz - STONE * 0.5);
      let y = floorAt(b, x, z) + STONE * FLAT * 1.15;
      for (const s of out) {
        const d = Math.hypot(s.x - x, s.z - z) / (STONE * 2);
        if (d < 1) y = Math.max(y, s.y + STONE * 2 * FLAT * Math.sqrt(1 - d * d));
      }
      const tip = 0.5 * b.depth;
      if (!best || y < best.y) best = { x, y, z, spin: rand() * 6.28, tipX: (z / b.rz) * -tip + (rand() - 0.5) * 0.25, tipZ: (x / b.rx) * tip + (rand() - 0.5) * 0.25 };
    }
    out.push(best!);
  }
  return out;
}
