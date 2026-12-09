import type { MovementState, PlayerAnimation } from '../../engine/types.ts';

/**
 * Procedural animation: joint angles for a primitive-built avatar, computed from the player's animation id, movement
 * state and a clock. No animation clips are needed (and none exist in the repo). Angles are radians, "pitch" is
 * positive when the limb swings forward, "roll" is positive when an arm lifts away from the body sideways.
 * Pure function of its inputs, so it is unit-tested and identical on every device.
 */
export interface LimbAngles {
  pitch: number;
  roll: number;
}

export interface Pose {
  /** Vertical offset of the whole body above its rest height, metres. */
  bodyY: number;
  /** Extra lowering used when seated (hips on the seat). */
  seated: boolean;
  bodyPitch: number;
  bodyRoll: number;
  headPitch: number;
  armL: LimbAngles;
  armR: LimbAngles;
  legL: number;
  legR: number;
}

const TAU = Math.PI * 2;
const REST: Pose = { bodyY: 0, seated: false, bodyPitch: 0, bodyRoll: 0, headPitch: 0, armL: { pitch: 0, roll: 0.06 }, armR: { pitch: 0, roll: 0.06 }, legL: 0, legR: 0 };

function fresh(): Pose {
  return { ...REST, armL: { ...REST.armL }, armR: { ...REST.armR } };
}

export function poseFor(animation: PlayerAnimation, movement: MovementState, t: number): Pose {
  const p = fresh();
  const seated = movement === 'sit';
  p.seated = seated;

  if (seated) {
    p.legL = Math.PI / 2;
    p.legR = Math.PI / 2;
    p.armL.pitch = 0.5;
    p.armR.pitch = 0.5;
    p.bodyY = Math.sin(t * 1.6) * 0.004;
    applyEmoteArms(p, animation, t, true);
    return p;
  }

  switch (animation) {
    case 'walk':
    case 'run': {
      const run = animation === 'run';
      const w = Math.sin(t * TAU * (run ? 2.4 : 1.6));
      const swing = run ? 0.95 : 0.55;
      p.legL = w * swing;
      p.legR = -w * swing;
      p.armL.pitch = -w * swing * 0.9;
      p.armR.pitch = w * swing * 0.9;
      p.bodyY = Math.abs(Math.cos(t * TAU * (run ? 2.4 : 1.6))) * (run ? 0.07 : 0.035);
      p.bodyPitch = run ? 0.18 : 0.04;
      break;
    }
    case 'wave':
    case 'dance':
    case 'clap':
    case 'laugh':
    case 'cry':
    case 'celebrate':
      applyEmoteArms(p, animation, t, false);
      break;
    default: {
      // idle / stand / sit (when not seated): gentle breathing.
      const b = Math.sin(t * 1.8);
      p.bodyY = b * 0.004;
      p.armL.roll = 0.06 + b * 0.015;
      p.armR.roll = 0.06 + b * 0.015;
    }
  }
  return p;
}

function applyEmoteArms(p: Pose, animation: PlayerAnimation, t: number, seated: boolean): void {
  switch (animation) {
    case 'wave': {
      p.armR.roll = 2.5;
      p.armR.pitch = 0;
      // Forearm wag is approximated by wobbling the whole arm around its raised position.
      p.armR.roll += Math.sin(t * TAU * 2.2) * 0.35;
      break;
    }
    case 'dance': {
      const s = Math.sin(t * TAU * 1.1);
      const c = Math.cos(t * TAU * 1.1);
      p.armL.roll = 1.9 + s * 0.5;
      p.armR.roll = 1.9 - s * 0.5;
      p.armL.pitch = c * 0.3;
      p.armR.pitch = -c * 0.3;
      p.bodyRoll = s * 0.12;
      if (!seated) {
        p.bodyY = Math.abs(c) * 0.06;
        p.legL = s * 0.35;
        p.legR = -s * 0.35;
      }
      break;
    }
    case 'clap': {
      const k = (Math.sin(t * TAU * 3) + 1) / 2;
      p.armL.pitch = 1.3;
      p.armR.pitch = 1.3;
      p.armL.roll = -0.05 - k * 0.5;
      p.armR.roll = -0.05 - k * 0.5;
      break;
    }
    case 'laugh': {
      p.bodyPitch = -0.12;
      p.headPitch = -0.25;
      p.bodyY = Math.abs(Math.sin(t * TAU * 4)) * 0.03;
      p.armL.pitch = 0.6;
      p.armR.pitch = 0.6;
      break;
    }
    case 'cry': {
      p.bodyPitch = 0.22;
      p.headPitch = 0.4;
      p.armL.pitch = 2.3;
      p.armR.pitch = 2.3;
      p.armL.roll = -0.25;
      p.armR.roll = -0.25;
      p.bodyY = Math.sin(t * TAU * 5) * 0.006;
      break;
    }
    case 'celebrate': {
      const s = Math.sin(t * TAU * 1.6);
      p.armL.roll = 2.7 + s * 0.15;
      p.armR.roll = 2.7 - s * 0.15;
      if (!seated) {
        p.bodyY = Math.abs(Math.sin(t * TAU * 1.6)) * 0.18;
        p.legL = 0;
      }
      break;
    }
    default:
      break;
  }
}
