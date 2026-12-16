import { AVATAR_HEIGHT_CM, IDLE_CLIP, createDefaultCreatorConfig, type AvatarCreatorConfig } from '../../../avatar/public.ts';
import type { MovementState, PlayerAnimation } from '../../engine/types.ts';

/**
 * Pure helpers for drawing players with their 3D avatars (the app's man and woman) in a 3D room: which animation clip a player's
 * state plays, the default avatar of someone without one, and the colours of the light stand-in used far away or while loading.
 */

/** Emotes that have their own clip in the avatar animation file (`assets/avatars/clips.glb`); the rest play the plain idle. Clip names are file data. */
const EMOTE_CLIP: Readonly<Partial<Record<PlayerAnimation, string>>> = {
  wave: 'Big_Heart_Gesture',
  dance: 'Step_Right_for_Exercise',
  clap: 'Stand_Clap_and_Sit_Down',
  laugh: 'Scheming_Hand_Rub',
  celebrate: 'Cheer_with_Both_Hands_1',
  handOnHip: 'Idle_12',
}; // i18n-ignore: clip names inside clips.glb

/** Clip (a name inside `clips.glb`) for a player's movement and current emote. Movement wins over an emote. */
export function clipFor(movement: MovementState, animation: PlayerAnimation): string {
  if (movement === 'sit') return 'Sit_and_Drink'; // i18n-ignore: clip name
  if (movement === 'run') return 'Running'; // i18n-ignore: clip name
  if (movement === 'walk') return 'Walking'; // i18n-ignore: clip name
  return EMOTE_CLIP[animation] ?? IDLE_CLIP;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const defaults = new Map<string, AvatarCreatorConfig>();

/** The default 3D avatar for a player whose own one is unknown (none saved yet, or not loaded): stable per user id. */
export function defaultAvatarFor(userId: string): AvatarCreatorConfig {
  let c = defaults.get(userId);
  if (!c) {
    c = createDefaultCreatorConfig(hash(userId) % 2 === 0 ? 'female' : 'male');
    defaults.set(userId, c);
  }
  return c;
}

/** Engine heading (0 = toward engine +z = scene -z) to the scene yaw of an avatar model that faces its local +z. */
export function sceneYaw(rot: number): number {
  return Math.PI - rot;
}

/** The two avatars are bald with a peach skin and black briefs; the far-away stand-in figure has the same colours. */
export function standInColors(_config: AvatarCreatorConfig): { skin: string; body: string; legs: string; hair: string } {
  return { skin: '#f0b99c', body: '#17171a', legs: '#17171a', hair: '#f0b99c' };
}

/** Standing height of an avatar in metres (fixed per sex). */
export function avatarHeightM(config: Pick<AvatarCreatorConfig, 'sex'>): number {
  return AVATAR_HEIGHT_CM[config.sex] / 100;
}
