/**
 * VehicleRegistry: the cars of SocialHub Racing. A car is data: driving numbers (read by `vehiclePhysics.ts`) and the shape the
 * renderer builds (`rendering/carModel.ts`). Names and descriptions are translated by id (`games.racing.cars.<id>.*`).
 *
 * Since phase 5 the cars are drawn from licensed models (Kenney Car Kit, CC0: `rendering/meshCar.ts`, licence record in
 * `assets/THIRD_PARTY.md`), scaled to `shape.length` / `shape.width`; `shape` also builds the procedural fallback body.
 */

export type BodyStyle = 'coupe' | 'supercar' | 'hatch' | 'muscle' | 'sedan';

export interface VehicleStats {
  /** Top speed on the road without nitro (m/s). */
  maxSpeed: number;
  /** Engine acceleration at standstill (m/s²); it falls off toward top speed. */
  accel: number;
  /** Braking deceleration (m/s²). */
  brake: number;
  /** Largest front-wheel angle at low speed (rad). */
  steer: number;
  /** Lateral grip: how fast sideways sliding is killed (1/s). */
  grip: number;
  /** Grip multiplier while drifting (lower = longer slides). */
  driftGrip: number;
  /** Extra yaw while drifting (multiplier). */
  driftYaw: number;
  /** Extra acceleration and top speed while nitro burns. */
  nitroAccel: number;
  nitroSpeed: number;
  /** Seconds of nitro a full tank holds. */
  nitroSeconds: number;
  /** Relative mass for car-to-car pushes (1 = average). */
  mass: number;
}

export interface VehicleShape {
  style: BodyStyle;
  /** Body length, width, height of the lower body (m). */
  length: number;
  width: number;
  height: number;
  /** Cabin: share of the length, its start from the nose (share), height above the body. */
  cabinLength: number;
  cabinStart: number;
  cabinHeight: number;
  wheelbase: number;
  wheelRadius: number;
  /** Ride height of the body floor (m). */
  ride: number;
  spoiler: boolean;
  /** Default paint (linear RGB 0..1) and the accent / rim colour. */
  paint: readonly [number, number, number];
  accent: readonly [number, number, number];
}

export interface VehicleSpec {
  id: string;
  stats: VehicleStats;
  shape: VehicleShape;
}

export const VEHICLES: readonly VehicleSpec[] = [
  {
    id: 'aurora_gt',
    stats: { maxSpeed: 62, accel: 17, brake: 30, steer: 0.52, grip: 9, driftGrip: 0.3, driftYaw: 1.35, nitroAccel: 13, nitroSpeed: 14, nitroSeconds: 3.4, mass: 1 },
    shape: { style: 'coupe', length: 4.4, width: 1.9, height: 0.62, cabinLength: 0.42, cabinStart: 0.34, cabinHeight: 0.5, wheelbase: 2.65, wheelRadius: 0.36, ride: 0.16, spoiler: false, paint: [0.02, 0.32, 0.9], accent: [0.85, 0.87, 0.9] },
  },
  {
    id: 'vortex_r',
    stats: { maxSpeed: 68, accel: 19, brake: 33, steer: 0.47, grip: 10, driftGrip: 0.26, driftYaw: 1.25, nitroAccel: 14, nitroSpeed: 15, nitroSeconds: 3, mass: 0.95 },
    shape: { style: 'supercar', length: 4.6, width: 2.0, height: 0.5, cabinLength: 0.36, cabinStart: 0.36, cabinHeight: 0.44, wheelbase: 2.75, wheelRadius: 0.37, ride: 0.12, spoiler: true, paint: [0.85, 0.08, 0.04], accent: [0.08, 0.08, 0.09] },
  },
  {
    id: 'nomad_x',
    stats: { maxSpeed: 57, accel: 18, brake: 29, steer: 0.58, grip: 8, driftGrip: 0.36, driftYaw: 1.5, nitroAccel: 12, nitroSpeed: 13, nitroSeconds: 4, mass: 1.05 },
    shape: { style: 'hatch', length: 4.0, width: 1.85, height: 0.72, cabinLength: 0.55, cabinStart: 0.32, cabinHeight: 0.58, wheelbase: 2.5, wheelRadius: 0.37, ride: 0.22, spoiler: true, paint: [0.95, 0.62, 0.02], accent: [0.1, 0.1, 0.1] },
  },
  {
    id: 'falcon_s',
    stats: { maxSpeed: 64, accel: 16, brake: 27, steer: 0.48, grip: 7.5, driftGrip: 0.24, driftYaw: 1.6, nitroAccel: 16, nitroSpeed: 16, nitroSeconds: 3.2, mass: 1.25 },
    shape: { style: 'muscle', length: 4.8, width: 1.98, height: 0.68, cabinLength: 0.38, cabinStart: 0.42, cabinHeight: 0.5, wheelbase: 2.85, wheelRadius: 0.38, ride: 0.16, spoiler: false, paint: [0.06, 0.06, 0.07], accent: [0.95, 0.75, 0.15] },
  },
  {
    id: 'pulse_e',
    stats: { maxSpeed: 60, accel: 21, brake: 31, steer: 0.5, grip: 9.5, driftGrip: 0.32, driftYaw: 1.3, nitroAccel: 11, nitroSpeed: 12, nitroSeconds: 4.4, mass: 1.1 },
    shape: { style: 'sedan', length: 4.7, width: 1.92, height: 0.64, cabinLength: 0.5, cabinStart: 0.3, cabinHeight: 0.54, wheelbase: 2.9, wheelRadius: 0.35, ride: 0.15, spoiler: false, paint: [0.88, 0.9, 0.92], accent: [0.0, 0.75, 0.85] },
  },
];

export const DEFAULT_VEHICLE_ID = 'aurora_gt';

export function getVehicle(id: string): VehicleSpec {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0]!;
}

/**
 * Paint choices a player may pick on top of the car's default paint (linear RGB). Index 0 = the car's own paint.
 * 0..7 are free for everybody; 8..13 are reward paints (phase 6) that must be unlocked with level and coins
 * (`REWARD_ITEMS` of src/features/rewards/engine/rewards.ts; the server refuses a locked one in racing_set_car).
 * An app that does not know an index draws the car's own colour (`paintOf`), so new paints never break older apps.
 */
export const PAINTS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], // placeholder for "default"
  [0.85, 0.08, 0.04],
  [0.02, 0.32, 0.9],
  [0.95, 0.62, 0.02],
  [0.05, 0.6, 0.2],
  [0.55, 0.05, 0.75],
  [0.88, 0.9, 0.92],
  [0.06, 0.06, 0.07],
  [0.66, 0.43, 0.04], // 8 gold (reward)
  [0.6, 0.67, 0.76], // 9 chrome (reward)
  [1, 0.02, 0.4], // 10 neon pink (reward)
  [0, 0.86, 1], // 11 neon cyan (reward)
  [0.4, 1, 0], // 12 lime (reward)
  [0.48, 0.17, 0.03], // 13 copper (reward)
];

/** Paints that are free for everybody (the rest are reward paints). */
export const FREE_PAINTS = 8;

export function paintOf(spec: VehicleSpec, paintIndex: number): readonly [number, number, number] {
  return paintIndex > 0 && paintIndex < PAINTS.length ? PAINTS[paintIndex]! : spec.shape.paint;
}

/** 0..1 bars for the car picker (shown as relative stats, not as numbers). */
export function statBars(spec: VehicleSpec): { speed: number; accel: number; handling: number; drift: number; nitro: number } {
  const s = spec.stats;
  return {
    speed: (s.maxSpeed - 50) / 20,
    accel: (s.accel - 14) / 8,
    handling: (s.grip * s.steer - 3.4) / 2.2,
    drift: (s.driftYaw / s.driftGrip - 3.5) / 4,
    nitro: (s.nitroSeconds * s.nitroAccel - 40) / 15,
  };
}
