/**
 * The animations of the two avatars (pure): the clips of `assets/avatars/clips.glb`, chosen from the owner's motion repository
 * (docs/ANIMATIONS.md). Both bodies have the same skeleton and play the same clips; the woman stands, walks and runs in her own way.
 */
import { AVATAR_CLIPS, type AvatarClipId, type AvatarCreatorConfig, type Sex } from './types.ts';

/** The clip a standing avatar plays when nothing else is chosen. */
export const IDLE_CLIP: AvatarClipId = 'Idle';

/** The clips avatars had until 2026-12-22 and what replaced each: profiles saved before that keep a fitting movement. */
export const FORMER_CLIPS: Readonly<Record<string, AvatarClipId>> = {
  Idle_11: 'Idle',
  Idle_12: 'Relaxed',
  Walking: 'Walk',
  Running: 'Run',
  Big_Heart_Gesture: 'Kiss',
  Cheer_with_Both_Hands_1: 'Celebrate',
  Scheming_Hand_Rub: 'Think',
  Stand_Clap_and_Sit_Down: 'Clap',
  Step_Right_for_Exercise: 'Salsa',
  mage_soell_cast_4: 'Victory',
  Walk_Backward_with_Grenade_inplace: 'Walk',
  Sit_and_Drink: 'Sit',
  Fall1: 'Yawn',
};

export function isAvatarClip(v: unknown): v is AvatarClipId {
  return typeof v === 'string' && (AVATAR_CLIPS as readonly string[]).includes(v);
}

/** A stored clip name as one of today's clips; null when it never was one. */
export function readClip(v: unknown): AvatarClipId | null {
  if (isAvatarClip(v)) return v;
  return typeof v === 'string' && Object.hasOwn(FORMER_CLIPS, v) ? FORMER_CLIPS[v]! : null;
}

/** The clip an avatar plays on its profile page: the chosen animation, else the idle clip. */
export function avatarClip(config: Pick<AvatarCreatorConfig, 'animation'>): AvatarClipId {
  return readClip(config.animation) ?? IDLE_CLIP;
}

/** How fast the floor passes under a walking or running avatar, metres a second on the 1.9 m model (`assets/avatars/info.json`, tested; the barista's walk with the tray has the legs of Walk). */
const GROUND_SPEED: Readonly<Record<Sex, Readonly<Record<string, number>>>> = {
  male: { Walk: 1.897, Run: 5.177, Staff_carry_walk: 1.897 },
  female: { Walk: 2.019, Run: 6.139, Staff_carry_walk: 1.897 },
};

/** How fast a clip plays so that the feet keep pace with the floor: `speed` in metres a second, `height` of the avatar in metres. 1 for every clip that stays in place. */
export function clipPace(clip: string, sex: Sex, speed: number, height: number): number {
  const own = GROUND_SPEED[sex][clip];
  return own ? Math.min(1.7, Math.max(0.55, speed / (own * (height / 1.9)))) : 1;
}
