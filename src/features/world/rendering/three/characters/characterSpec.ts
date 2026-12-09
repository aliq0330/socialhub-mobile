import type { MovementState, PlayerAnimation } from '../../../engine/types.ts';

/**
 * Pure rules for the photo-real character spike: which outfit shows which mesh parts, and which animation clip plays for
 * a player's animation. No Three.js, no React Native, so it is unit-tested in Node. The mesh and clip names come from the
 * character files themselves (Rocketbox-based models and the retargeted clip set of an earlier prototype).
 */
export const CHARACTER_IDS = ['sophia', 'daniel'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export type OutfitId = 'original' | 'formal' | 'shirt' | 'tee';

/** Mesh parts visible per outfit. Hair and the head/hands mesh ("Body") are always visible. */
export const OUTFIT_PARTS: Readonly<Record<OutfitId, readonly string[]>> = {
  original: ['Outfit_original', 'Skin_original'],
  formal: ['Outfit_formal', 'Skin_formal'],
  shirt: ['Top_shirt', 'Skin_shirt', 'Trousers', 'Shoes'],
  tee: ['Top_tee', 'Skin_tee', 'Trousers', 'Shoes'],
};

export const ALWAYS_VISIBLE: readonly string[] = ['Body', 'Hair'];

const SWITCHABLE = new Set(Object.values(OUTFIT_PARTS).flat());

/** The outfits a character really offers (a character without the formal meshes simply does not list "formal"). */
export function availableOutfits(meshNames: Iterable<string>): OutfitId[] {
  const have = new Set(meshNames);
  return (Object.keys(OUTFIT_PARTS) as OutfitId[]).filter((o) => OUTFIT_PARTS[o].every((p) => have.has(p)));
}

/** Whether a mesh is drawn for the chosen outfit. Unknown meshes stay visible rather than vanishing. */
export function isPartVisible(meshName: string, outfit: OutfitId): boolean {
  if (ALWAYS_VISIBLE.includes(meshName)) return true;
  if (!SWITCHABLE.has(meshName)) return true;
  return OUTFIT_PARTS[outfit].includes(meshName);
}

/** The clips in the animation file. */
export const CLIP_NAMES = [
  'Idle_Loop',
  'Idle_Talking_Loop',
  'Walk_Loop',
  'Interact',
  'Sitting_Enter',
  'Sitting_Idle_Loop',
  'Sitting_Talking_Loop',
  'Sitting_Exit',
  'Dance_Loop',
  'Dance_Disko',
  'Dance_HipHop',
  'Dance_Vals',
  'Dance_Zipla',
  'Dance_Robot',
  'Dance_Kol',
] as const;
export type ClipName = (typeof CLIP_NAMES)[number];

export interface ClipChoice {
  clip: ClipName;
  loop: boolean;
  timeScale: number;
  /** True when the clip is only an approximation of the requested animation (there is no dedicated clip). */
  approximate: boolean;
}

/**
 * Which clip plays for a world animation. Dedicated clips exist for idle, walk, sit and dance. Run, wave, clap, laugh, cry and
 * celebrate have none in this set, so they use the closest clip and are flagged `approximate`: the UI and docs must not
 * claim those animations exist.
 */
export function clipFor(animation: PlayerAnimation, movement: MovementState): ClipChoice {
  if (movement === 'sit') {
    return animation === 'laugh' || animation === 'wave' ? { clip: 'Sitting_Talking_Loop', loop: true, timeScale: 1, approximate: true } : { clip: 'Sitting_Idle_Loop', loop: true, timeScale: 1, approximate: false };
  }
  switch (animation) {
    case 'walk':
      return { clip: 'Walk_Loop', loop: true, timeScale: 1.35, approximate: false };
    case 'run':
      return { clip: 'Walk_Loop', loop: true, timeScale: 2.1, approximate: true };
    case 'dance':
      return { clip: 'Dance_Loop', loop: true, timeScale: 1, approximate: false };
    case 'celebrate':
      return { clip: 'Dance_Disko', loop: true, timeScale: 1, approximate: true };
    case 'wave':
    case 'clap':
      return { clip: 'Interact', loop: false, timeScale: 1, approximate: true };
    case 'laugh':
      return { clip: 'Idle_Talking_Loop', loop: true, timeScale: 1, approximate: true };
    case 'cry':
    case 'sit':
    case 'stand':
    case 'idle':
    default:
      return { clip: 'Idle_Loop', loop: true, timeScale: 1, approximate: animation === 'cry' };
  }
}

/**
 * The animation clips were authored for one rig whose hips sit at a certain height. A character with different
 * proportions needs the hip translation scaled around the clip's own rest hips, or its feet float or sink.
 */
export function scaleHipTrack(values: ArrayLike<number>, clipHip: { x: number; y: number; z: number }, modelHip: { x: number; y: number; z: number }): number[] {
  const ratio = clipHip.y === 0 ? 1 : modelHip.y / clipHip.y;
  const out: number[] = new Array(values.length);
  for (let i = 0; i + 2 < values.length; i += 3) {
    out[i] = modelHip.x + ratio * (values[i]! - clipHip.x);
    out[i + 1] = modelHip.y + ratio * (values[i + 1]! - clipHip.y);
    out[i + 2] = modelHip.z + ratio * (values[i + 2]! - clipHip.z);
  }
  return out;
}

export interface TextureEntry {
  file: string;
  alphaMode: 'OPAQUE' | 'MASK' | 'BLEND';
  alphaCutoff: number;
  doubleSided: boolean;
}
export type TextureManifest = Readonly<{ id: string; nodes: Readonly<Record<string, TextureEntry>> }>;
