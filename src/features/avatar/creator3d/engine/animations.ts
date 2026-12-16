/**
 * The animations of the two avatars (pure). They are the 13 clips of the owner's Meshy man (`assets/avatars/clips.glb`); the
 * woman has the same skeleton and plays them too (with her own walking and running). Nothing else is animated.
 */
import { AVATAR_CLIPS, type AvatarClipId, type AvatarCreatorConfig } from './types.ts';

/** The clip a standing avatar plays when nothing else is chosen. */
export const IDLE_CLIP: AvatarClipId = 'Idle_11';

export function isAvatarClip(v: unknown): v is AvatarClipId {
  return typeof v === 'string' && (AVATAR_CLIPS as readonly string[]).includes(v);
}

/** The clip an avatar plays on its profile page: the chosen animation, else the idle clip. */
export function avatarClip(config: Pick<AvatarCreatorConfig, 'animation'>): AvatarClipId {
  return config.animation && isAvatarClip(config.animation) ? config.animation : IDLE_CLIP;
}
