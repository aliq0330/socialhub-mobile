import type { CarState } from './vehiclePhysics.ts';
import type { VehicleSpec } from './vehicles.ts';

/**
 * CollisionSystem (car against car). Each car is two circles along its length (front and rear axle area), which hugs a car body
 * well enough for arcade racing and is cheap: 8 cars = 28 pairs × 4 circle tests per step. Overlaps are pushed apart by mass and
 * the closing speed along the contact normal is exchanged with a little bounce; an off-centre hit also adds a spin.
 * Barriers are handled in vehiclePhysics.ts. Cars in their respawn grace (`ghost`) and cars far apart in height do not collide.
 */

export interface CarBody {
  id: string;
  state: CarState;
  spec: VehicleSpec;
}

export interface Contact {
  a: string;
  b: string;
  /** Closing speed along the normal before the hit (m/s). */
  impact: number;
  x: number;
  y: number;
  z: number;
}

const RESTITUTION = 0.35;

function circles(c: CarState, spec: VehicleSpec): [number, number, number][] {
  const fx = Math.sin(c.heading),
    fz = Math.cos(c.heading);
  const off = spec.shape.length * 0.28;
  const r = spec.shape.width * 0.5;
  return [
    [c.x + fx * off, c.z + fz * off, r],
    [c.x - fx * off, c.z - fz * off, r],
  ];
}

/** Resolves every overlapping pair once (in a fixed order, so the result is deterministic). Mutates the states. */
export function collideCars(cars: readonly CarBody[]): Contact[] {
  const contacts: Contact[] = [];
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const A = cars[i]!,
        B = cars[j]!;
      const a = A.state,
        b = B.state;
      if (a.ghost > 0 || b.ghost > 0 || Math.abs(a.y - b.y) > 1.6) continue;
      const reach = (A.spec.shape.length + B.spec.shape.length) * 0.5 + 0.5;
      if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > reach * reach) continue;
      // Deepest circle overlap.
      let best = 0,
        nx = 0,
        nz = 0,
        cx = 0,
        cz = 0;
      for (const ca of circles(a, A.spec)) {
        for (const cb of circles(b, B.spec)) {
          const dx = cb[0] - ca[0],
            dz = cb[1] - ca[1];
          const d = Math.hypot(dx, dz);
          const pen = ca[2] + cb[2] - d;
          if (pen > best) {
            best = pen;
            nx = d > 1e-6 ? dx / d : 1;
            nz = d > 1e-6 ? dz / d : 0;
            cx = (ca[0] + cb[0]) / 2;
            cz = (ca[1] + cb[1]) / 2;
          }
        }
      }
      if (best <= 0) continue;
      const ma = A.spec.stats.mass,
        mb = B.spec.stats.mass;
      const ka = mb / (ma + mb),
        kb = ma / (ma + mb);
      a.x -= nx * best * ka;
      a.z -= nz * best * ka;
      b.x += nx * best * kb;
      b.z += nz * best * kb;
      const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      let impact = 0;
      if (vn < 0) {
        const J = (-(1 + RESTITUTION) * vn) / (1 / ma + 1 / mb);
        a.vx -= (J / ma) * nx;
        a.vz -= (J / ma) * nz;
        b.vx += (J / mb) * nx;
        b.vz += (J / mb) * nz;
        impact = -vn;
        // Spin from an off-centre hit: the lever is the contact point relative to each car's centre.
        const spin = (car: CarState, m: number, dir: number) => {
          const lx = cx - car.x,
            lz = cz - car.z;
          const torque = (lx * nz - lz * nx) * dir;
          car.yawRate += (torque * J * 0.04) / m;
        };
        spin(a, ma, -1);
        spin(b, mb, 1);
        if (impact > 3) {
          a.driftCombo = 0;
          b.driftCombo = 0;
        }
      }
      contacts.push({ a: A.id, b: B.id, impact, x: cx, y: (a.y + b.y) / 2 + 0.5, z: cz });
    }
  }
  return contacts;
}
