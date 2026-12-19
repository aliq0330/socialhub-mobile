/**
 * The wings of the avatars (pure). A wing file (`assets/avatars/wings/<id>.glb`, built by `tools/avatars/build_wings.py`) is one
 * skinned mesh with its own small rig. It is not skinned to the body: the runtime (`runtime/wings.ts`) hangs it on the body's
 * upper-back bone, at the middle of the two collar bones, so every clip of the body carries it, and bends the two wing arms
 * by the numbers below. The placement is what the owner fitted in the wing lab page (2026-12-19) and found exact on the body.
 */
import { WING_IDS, type WingId } from './types.ts';

export interface WingDef {
  id: WingId;
}

export const WINGS: readonly WingDef[] = [{ id: 'celestial' }];

export function isWingId(v: unknown): v is WingId {
  return typeof v === 'string' && (WING_IDS as readonly string[]).includes(v);
}

/**
 * Where the wings hang, in the 1.9 m space of the models (the runtime's parents carry the body's own scale, so the same numbers
 * fit the man and the woman). `centre` is the middle of the wings' own bounding box (the pivot); they are turned half a circle so
 * they face the back.
 */
export const WING_PLACEMENT = {
  /** Wing size against the 1.9 m model. */
  scale: 0.78,
  /** From the middle of the collar bones, in the model's own axes: x sideways, y up, z forward (so -0.12 is behind the back). */
  offset: { x: 0, y: 0, z: -0.12 },
  /** Turn around the up axis (radians): the wings face the back. */
  turn: Math.PI,
  /** Wing arm bones (names in the file after the "Wing_" prefix is added) and the direction each turns: the first +, the second -. */
  arms: ['Wing_Bone_002', 'Wing_Bone_004'],
  /** The widest swing of an arm in a flap (degrees); the motions below use a share of it. */
  swingDeg: 30,
} as const;

export type WingMotion = 'idle' | 'walk' | 'run';

/** The wing motion that goes with a clip: the running clip beats the wings hard, the walking ones softly, everything else breathes. */
export function wingMotionFor(clip: string): WingMotion {
  if (clip === 'Running') return 'run';
  if (clip === 'Walking' || clip === 'Walk_Backward_with_Grenade_inplace') return 'walk';
  return 'idle';
}

export interface WingPose {
  /** Turn of the first arm around its own Y axis (radians); the second arm turns the opposite way. */
  arm: number;
  /** Lean of the whole wing backwards-forwards around the X axis (radians, added to the tilt). */
  lean: number;
}

/** The wings' pose at a time (seconds) for a motion: a gentle breathing at rest, a steady beat in a walk, a fast one with a lean in a run. */
export function wingPose(motion: WingMotion, seconds: number): WingPose {
  const swing = (WING_PLACEMENT.swingDeg * Math.PI) / 180;
  if (motion === 'run') return { arm: Math.sin(seconds * 10) * swing * 0.2, lean: -0.48 + Math.sin(seconds * 10) * 0.055 };
  if (motion === 'walk') return { arm: Math.sin(seconds * 5) * swing * 0.12, lean: -0.16 + Math.sin(seconds * 5) * 0.025 };
  return { arm: Math.sin(seconds * 1.05) * swing * 0.08, lean: 0 };
}
