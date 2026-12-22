import { AVATAR_HEIGHT_CM, IDLE_CLIP, createDefaultCreatorConfig, type AvatarClipId, type AvatarCreatorConfig } from '../../../avatar/public.ts';
import type { MovementState, PlayerAnimation } from '../../engine/types.ts';

/**
 * Pure helpers for drawing players with their 3D avatars (the app's man and woman) in a 3D room: which animation clip a player's
 * state plays, the default avatar of someone without one, and the colours of the light stand-in used far away or while loading.
 */

/** The avatar clip (`assets/avatars/clips.glb`) of each emote; the rest stand. Clip names are file data. */
const EMOTE_CLIP: Readonly<Partial<Record<PlayerAnimation, AvatarClipId>>> = {
  wave: 'Wave',
  dance: 'Hip_hop',
  clap: 'Clap',
  laugh: 'Laugh',
  cry: 'Cry',
  celebrate: 'Celebrate',
  handOnHip: 'Hands_on_hips',
  salute: 'Salute',
  kiss: 'Kiss',
  macarena: 'Macarena',
  twist: 'Twist',
  salsa: 'Salsa',
  robot: 'Robot',
  samba: 'Samba',
  belly: 'Belly_dance',
  shuffle: 'Shuffle',
};

/** Clip (a name inside `clips.glb`) for a player's movement and current emote. Walking wins over an emote; who sits claps and laughs sitting. */
export function clipFor(movement: MovementState, animation: PlayerAnimation): AvatarClipId {
  if (movement === 'sit') return animation === 'clap' ? 'Sit_clap' : animation === 'laugh' ? 'Sit_laugh' : 'Sit';
  if (movement === 'run') return 'Run';
  if (movement === 'walk') return 'Walk';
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
