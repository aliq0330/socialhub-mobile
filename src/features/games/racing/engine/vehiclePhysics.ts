import { FALL_LIMIT_M, GRAVITY, OFF_ROAD_RESPAWN_S, STEP, WRONG_WAY_RESPAWN_S } from './config.ts';
import type { CarInput } from './input.ts';
import { clamp, damp, sign, wrapAngle } from './math.ts';
import type { RaceMode } from './modes.ts';
import { edges, groundHeight, pointAt, project, type Track } from './trackGeometry.ts';
import type { VehicleSpec } from './vehicles.ts';

/**
 * VehiclePhysics: an arcade car on a fixed time step (config.STEP). A "bicycle" model in the ground plane (heading, velocity in the
 * world frame, lateral grip that kills sideways sliding) plus a vertical axis that follows the road height and leaves it over
 * crests (air time, landing). Drift lowers the lateral grip and raises the yaw; nitro adds thrust and top speed. Suspension pitch
 * and roll are springs driven by the accelerations (they move the body, not the car).
 *
 * Deterministic: the same start state and the same inputs give the same states (no randomness, no wall clock), which is what lets
 * a race server run the very same code (docs/RACING-GAME.md §4).
 */

export interface CarState {
  x: number;
  y: number;
  z: number;
  /** Heading θ: forward = (sin θ, cos θ). */
  heading: number;
  /** Velocity in the world frame (m/s). */
  vx: number;
  vy: number;
  vz: number;
  yawRate: number;
  /** Front wheel angle (rad, right positive). */
  steer: number;
  /** Signed speed along the heading (m/s), cached for HUD and effects. */
  speed: number;
  /** Sideways speed (m/s, right positive) and slip angle (rad). */
  lateral: number;
  slip: number;
  grounded: boolean;
  airTime: number;
  /** Ground height last step (for the vertical speed of the road). */
  groundY: number;
  /** Nitro tank 0..1 and whether it burns this step. */
  nitro: number;
  nitroOn: boolean;
  drifting: boolean;
  driftTime: number;
  /** Points of the drift in progress (banked into driftScore when the drift ends cleanly). */
  driftCombo: number;
  driftScore: number;
  /** Suspension (visual): body pitch / roll and their spring velocities. */
  pitch: number;
  roll: number;
  pitchVel: number;
  rollVel: number;
  /** Wheel rotation angle (rad) for the renderer. */
  wheelSpin: number;
  /** Track projection: segment hint, distance along the lap, metres right of centre, 0 = road / 1 = run-off. */
  seg: number;
  s: number;
  lat: number;
  surface: number;
  offRoadTime: number;
  wrongWayTime: number;
  stuckTime: number;
  /** Seconds left of the respawn grace (no collisions while > 0). */
  ghost: number;
  /** Throttle / brake of the last step (lights and sounds). */
  braking: boolean;
  throttle: number;
  /** Previous step's pose, for render interpolation. */
  px: number;
  py: number;
  pz: number;
  pHeading: number;
}

/** What happened to one car in one step (the race turns these into events for effects and sounds). */
export interface StepReport {
  wall: number;
  landed: number;
  driftStarted: boolean;
  driftEnded: boolean;
  driftBanked: number;
  driftLost: boolean;
  nitroStarted: boolean;
  respawned: boolean;
}

export function newReport(): StepReport {
  return { wall: 0, landed: 0, driftStarted: false, driftEnded: false, driftBanked: 0, driftLost: false, nitroStarted: false, respawned: false };
}

/** A car standing on the road at distance `s` and `lat` metres right of the centre line, facing the direction of travel. */
export function placeCar(track: Track, s: number, lat: number): CarState {
  const c = pointAt(track, s);
  const x = c.x - c.tz * lat,
    z = c.z + c.tx * lat;
  const p = project(track, x, z);
  const y = groundHeight(track, p);
  const heading = Math.atan2(c.tx, c.tz);
  return {
    x, y, z, heading, vx: 0, vy: 0, vz: 0, yawRate: 0, steer: 0, speed: 0, lateral: 0, slip: 0, grounded: true, airTime: 0, groundY: y,
    nitro: 0.35, nitroOn: false, drifting: false, driftTime: 0, driftCombo: 0, driftScore: 0, pitch: 0, roll: 0, pitchVel: 0, rollVel: 0,
    wheelSpin: 0, seg: p.i, s: p.s, lat: p.lat, surface: 0, offRoadTime: 0, wrongWayTime: 0, stuckTime: 0, ghost: 0, braking: false, throttle: 0,
    px: x, py: y, pz: z, pHeading: heading,
  };
}

/** Half the car's width used against the barrier (m). */
const CAR_HALF_WIDTH = 0.95;
const DRIFT_MIN_SPEED = 13;
const DRIFT_EXIT_SPEED = 8;
const WALL_RESTITUTION = 0.25;

export interface PhysicsRules {
  mode: RaceMode;
  nitroEnabled: boolean;
}

/**
 * Advances one car by one fixed step. `frozen` holds it on the grid (countdown): it settles on its springs but does not move.
 * Mutates `c` and returns what happened.
 */
export function stepVehicle(c: CarState, spec: VehicleSpec, input: CarInput, track: Track, rules: PhysicsRules, frozen = false): StepReport {
  const dt = STEP;
  const S = spec.stats;
  const rep = newReport();
  c.px = c.x;
  c.py = c.y;
  c.pz = c.z;
  c.pHeading = c.heading;
  if (c.ghost > 0) c.ghost = Math.max(0, c.ghost - dt);

  const steerIn = clamp(input.steer, -1, 1);
  const throttle = frozen ? 0 : clamp(input.throttle);
  const brake = frozen ? 0 : clamp(input.brake);
  c.throttle = throttle;
  c.braking = brake > 0 && c.speed > 0.5;

  const fx = Math.sin(c.heading),
    fz = Math.cos(c.heading);
  const rx = -fz,
    rz = fx;
  let vLong = c.vx * fx + c.vz * fz;
  let vLat = c.vx * rx + c.vz * rz;
  const speedAbs = Math.hypot(vLong, vLat);

  // Steering: the largest wheel angle falls with speed, so a full press is safe at 200 km/h and still turns tight at low speed.
  const maxSteer = S.steer / (1 + speedAbs / 20);
  c.steer = damp(c.steer, steerIn * maxSteer, 16, dt);

  const onRoad = c.surface === 0;
  const gripMul = onRoad ? 1 : 0.7;
  let aLong = 0;
  let aLat = 0;

  if (frozen) {
    vLong = 0;
    vLat = 0;
    c.yawRate = 0;
    c.drifting = false;
    c.nitroOn = false;
  } else if (c.grounded) {
    // Nitro: burns while the button is held and the tank is not empty; it also works as full throttle.
    const wantNitro = rules.nitroEnabled && input.nitro && c.nitro > 0.01 && vLong > -1;
    if (wantNitro && !c.nitroOn) rep.nitroStarted = true;
    c.nitroOn = wantNitro;
    const top = (S.maxSpeed + (c.nitroOn ? S.nitroSpeed : 0)) * (onRoad ? 1 : 0.62);
    const thr = Math.max(throttle, c.nitroOn ? 1 : 0);
    if (thr > 0 && vLong > -0.5) {
      const room = clamp(1 - vLong / top, -0.6, 1);
      aLong += S.accel * thr * room;
      if (c.nitroOn) aLong += S.nitroAccel * rules.mode.nitroPower * clamp(1 - vLong / top, 0, 1) + 3;
    }
    if (brake > 0) {
      if (vLong > 0.5) aLong -= S.brake * brake;
      else if (vLong > -11) aLong -= 9 * brake; // reverse
    }
    // Rolling resistance and air drag; the run-off is slow.
    aLong -= sign(vLong) * (0.45 + (onRoad ? 0 : 5)) + 0.0011 * vLong * Math.abs(vLong);
    if (thr === 0 && brake === 0 && Math.abs(vLong) < 0.4) {
      aLong = 0;
      vLong = 0;
    }

    // Drift state: entered with the drift button + speed + steering, kept while the button is held.
    const canDrift = vLong > DRIFT_MIN_SPEED && Math.abs(steerIn) > 0.25;
    if (!c.drifting && input.drift && canDrift) {
      c.drifting = true;
      c.driftTime = 0;
      c.driftCombo = 0;
      rep.driftStarted = true;
    } else if (c.drifting && (!input.drift || vLong < DRIFT_EXIT_SPEED)) {
      endDrift(c, rep, true);
    }
    if (c.drifting) {
      c.driftTime += dt;
      aLong -= 2.2; // the tyres scrub speed
    }

    vLong += aLong * dt;

    // Lateral grip: sideways speed decays; drifting keeps much of it (the slide). Part of the grip turns back into forward speed.
    // In a drift the grip rises with the slip angle, so a slide settles at 20–35° instead of spinning out.
    const slipNow = Math.abs(Math.atan2(vLat, Math.max(1, Math.abs(vLong))));
    const gripRate = S.grip * gripMul * (c.drifting ? S.driftGrip * (1 + 3 * slipNow) : 1);
    const before = vLat;
    vLat *= Math.exp(-gripRate * dt);
    if (c.drifting) vLong += Math.abs(before - vLat) * 0.3;
    aLat = (vLat - before) / dt;

    // Yaw: bicycle model; drifting turns harder. Positive steer turns right = heading decreases.
    const wheelbase = spec.shape.wheelbase;
    let yawTarget = -(vLong * Math.tan(c.steer)) / wheelbase;
    if (c.drifting) yawTarget = clamp(yawTarget * S.driftYaw - steerIn * 0.3, -1.5, 1.5);
    else yawTarget = clamp(yawTarget, -2.2, 2.2);
    c.yawRate = damp(c.yawRate, yawTarget, c.drifting ? 7 : 14, dt);

    // Drift points: slip angle × speed while sliding.
    if (c.drifting) {
      const slip = Math.abs(Math.atan2(vLat, Math.max(1, Math.abs(vLong))));
      if (slip > 0.12 && vLong > 10) c.driftCombo += slip * vLong * dt * 12 * rules.mode.driftPoints;
      if (rules.nitroEnabled) c.nitro = Math.min(1, c.nitro + rules.mode.nitroFromDrift * dt);
    }
    if (c.nitroOn) c.nitro = Math.max(0, c.nitro - dt / S.nitroSeconds);
    else if (rules.nitroEnabled) c.nitro = Math.min(1, c.nitro + rules.mode.nitroPassive * dt);
  } else {
    // Air: no grip and no thrust; a little air control on the yaw; the car keeps its velocity.
    c.nitroOn = false;
    c.yawRate = damp(c.yawRate, -steerIn * 1.1, 3, dt);
    if (c.drifting) endDrift(c, rep, true);
  }

  // Back to the world frame with the old heading, then turn.
  c.vx = fx * vLong + rx * vLat;
  c.vz = fz * vLong + rz * vLat;
  c.heading += c.yawRate * dt;
  c.x += c.vx * dt;
  c.z += c.vz * dt;

  // Road: where are we, and how high is the ground?
  const p = project(track, c.x, c.z, c.seg);
  c.seg = p.i;
  c.s = p.s;
  c.lat = p.lat;
  const e = edges(track, p.s);
  c.surface = Math.abs(p.lat) <= e.road ? 0 : 1;
  // Barrier: pushed back inside, the velocity into the wall is reflected (softly) and some speed is scrubbed off.
  const limit = e.barrier - CAR_HALF_WIDTH;
  if (Math.abs(p.lat) > limit) {
    const side = sign(p.lat);
    const pt = pointAt(track, p.s);
    const nx = -pt.tz * side,
      nz = pt.tx * side; // outward normal
    const over = Math.abs(p.lat) - limit;
    c.x -= nx * over;
    c.z -= nz * over;
    c.lat = side * limit;
    const vn = c.vx * nx + c.vz * nz;
    if (vn > 0) {
      // Split into the part along the wall (kept, lightly scrubbed: arcade scraping) and the part into it (reflected softly).
      const tvx = c.vx - vn * nx,
        tvz = c.vz - vn * nz;
      const scrub = clamp(1 - vn * 0.006, 0.82, 1);
      c.vx = tvx * scrub - WALL_RESTITUTION * vn * nx;
      c.vz = tvz * scrub - WALL_RESTITUTION * vn * nz;
      c.yawRate *= 0.5;
      // Arcade wall: a nose pointed into the barrier is turned towards the road direction, so the car slides along the wall
      // instead of staying pinned against it while the player holds the steering.
      const fx = Math.sin(c.heading),
        fz = Math.cos(c.heading);
      const into = fx * nx + fz * nz;
      if (into > 0) {
        const dir = fx * pt.tx + fz * pt.tz >= 0 ? 1 : -1;
        const along = Math.atan2(pt.tx * dir, pt.tz * dir);
        c.heading += wrapAngle(along - c.heading) * clamp(0.12 + into * 0.3, 0, 0.45);
      }
      rep.wall = vn;
      if (c.drifting && vn > 2) {
        c.driftCombo = 0;
        rep.driftLost = true;
        endDrift(c, rep, false);
      }
    }
  }
  const ground = groundHeight(track, { i: c.seg, s: c.s, lat: c.lat });
  const roadVy = (ground - c.groundY) / dt;
  if (frozen) {
    c.y = ground;
    c.vy = 0;
    c.grounded = true;
  } else if (c.grounded) {
    // Over a crest the road falls away faster than gravity can pull the car down: it takes off.
    if (roadVy < c.vy - GRAVITY * dt * 1.5 && vLong > 18) {
      c.grounded = false;
      c.airTime = 0;
      c.vy -= GRAVITY * dt;
      c.y += c.vy * dt;
    } else {
      c.y = ground;
      c.vy = roadVy;
    }
  } else {
    c.vy -= GRAVITY * dt;
    c.y += c.vy * dt;
    c.airTime += dt;
    if (c.y <= ground) {
      rep.landed = Math.max(0, roadVy - c.vy);
      c.y = ground;
      c.vy = roadVy;
      c.grounded = true;
      c.pitchVel -= rep.landed * 0.05;
    }
  }
  c.groundY = ground;

  // Cached values for HUD / effects.
  const nfx = Math.sin(c.heading),
    nfz = Math.cos(c.heading);
  c.speed = c.vx * nfx + c.vz * nfz;
  c.lateral = c.vx * -nfz + c.vz * nfx;
  c.slip = Math.atan2(c.lateral, Math.max(1, Math.abs(c.speed)));
  c.wheelSpin = (c.wheelSpin + (c.speed / spec.shape.wheelRadius) * dt) % (Math.PI * 2);

  // Suspension springs (visual): nose dips under braking, squats under throttle, body rolls out of the turn.
  const pitchTarget = clamp(-aLong * 0.006, -0.06, 0.06);
  const rollTarget = clamp(-aLat * 0.004 + c.yawRate * c.speed * 0.0016, -0.08, 0.08);
  c.pitchVel += ((pitchTarget - c.pitch) * 160 - c.pitchVel * 14) * dt;
  c.rollVel += ((rollTarget - c.roll) * 140 - c.rollVel * 12) * dt;
  c.pitch = clamp(c.pitch + c.pitchVel * dt, -0.12, 0.12);
  c.roll = clamp(c.roll + c.rollVel * dt, -0.14, 0.14);

  // Put back on the road: fell off, stuck on the run-off, driving the wrong way, or asked while stuck.
  if (!frozen) {
    const t = pointAt(track, c.s);
    const along = c.speed * (Math.sin(c.heading) * t.tx + Math.cos(c.heading) * t.tz) / Math.max(0.1, Math.abs(c.speed));
    c.offRoadTime = c.surface === 1 ? c.offRoadTime + dt : 0;
    c.wrongWayTime = along < -0.3 && Math.abs(c.speed) > 4 ? c.wrongWayTime + dt : 0;
    c.stuckTime = Math.abs(c.speed) < 2 && (throttle > 0 || brake > 0) ? c.stuckTime + dt : 0;
    const fell = c.y < ground - FALL_LIMIT_M;
    const stuckOff = c.offRoadTime > OFF_ROAD_RESPAWN_S && Math.abs(c.speed) < 8;
    const asked = input.respawn && (c.stuckTime > 1 || c.surface === 1 || c.wrongWayTime > 1);
    if (fell || stuckOff || c.wrongWayTime > WRONG_WAY_RESPAWN_S || c.stuckTime > 6 || asked) {
      respawn(c, track);
      rep.respawned = true;
    }
  }
  return rep;
}

function endDrift(c: CarState, rep: StepReport, clean: boolean): void {
  if (clean && c.driftTime > 0.5 && c.driftCombo > 0) {
    const pts = Math.round(c.driftCombo);
    c.driftScore += pts;
    rep.driftBanked = pts;
  }
  c.drifting = false;
  c.driftCombo = 0;
  c.driftTime = 0;
  rep.driftEnded = true;
}

/**
 * Puts the car back in the middle of the road where it is now, facing the direction of travel, at a third of its speed, with a
 * short grace without collisions. It is placed where it already was along the lap, so a respawn never gains distance.
 */
export function respawn(c: CarState, track: Track): void {
  const keep = Math.max(6, Math.abs(c.speed) * 0.35);
  const nitro = c.nitro,
    score = c.driftScore;
  const fresh = placeCar(track, c.s, 0);
  Object.assign(c, fresh);
  c.nitro = nitro;
  c.driftScore = score;
  c.vx = Math.sin(c.heading) * keep;
  c.vz = Math.cos(c.heading) * keep;
  c.speed = keep;
  c.ghost = 1.5;
}
