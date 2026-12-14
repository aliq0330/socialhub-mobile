import { createDefaultCreatorConfig, type AvatarCreatorConfig } from '../../../avatar/public.ts';
import type { MovementState, PlayerAnimation } from '../../engine/types.ts';

/**
 * Pure helpers for drawing players with their 3D avatars (the creator's characters) in a 3D room: which animation clip a player's
 * state plays, the default avatar of someone without one, and the colours of the light stand-in used far away or while loading.
 */

/** Emotes that have their own clip in the avatar animation file; the rest play the plain idle. Clip names are file data. */
const EMOTE_CLIP: Readonly<Partial<Record<PlayerAnimation, string>>> = { wave: 'Wave', dance: 'Dance (groove)', clap: 'Clap', laugh: 'Laugh', celebrate: 'Cheer', handOnHip: 'Left hand on hip' }; // i18n-ignore: clip names inside anims.glb

/** Clip (a name inside the avatar's anims.glb) for a player's movement and current emote. Movement wins over an emote. */
export function clipFor(movement: MovementState, animation: PlayerAnimation): string {
  if (movement === 'sit') return 'Sit idle (chair)'; // i18n-ignore: clip name
  if (movement === 'run') return 'Run'; // i18n-ignore: clip name
  if (movement === 'walk') return 'Walk'; // i18n-ignore: clip name
  return EMOTE_CLIP[animation] ?? 'Idle'; // i18n-ignore: clip name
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

const SKIN_BASE: ReadonlyArray<[RegExp, string]> = [
  [/african/, '#6b4430'],
  [/asian/, '#e2b38c'],
  [/old|middleage/, '#e0ac8a'],
  [/realistic_male/, '#d9a283'],
  [/realistic_female/, '#e8bc9c'],
];

function mul(a: string, b: string): string {
  const ok = (h: string) => /^#[0-9a-fA-F]{6}$/.test(h);
  if (!ok(a)) return '#d8a988';
  if (!ok(b)) return a;
  const c = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round((c(a, i) * c(b, i)) / 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Colours of the simple stand-in figure, taken from the avatar so a far-away player still looks like themself. */
export function standInColors(config: AvatarCreatorConfig): { skin: string; body: string; legs: string; hair: string } {
  const base = SKIN_BASE.find(([re]) => re.test(config.appearance.skinTexture))?.[1] ?? '#e8b896';
  const top = config.clothing.fullBody ?? config.clothing.outer ?? config.clothing.top;
  const bottom = config.clothing.fullBody ?? config.clothing.bottom;
  const colour = (id: string | undefined, fallback: string) => (id ? (config.clothingColors[id] ?? fallback) : fallback);
  return {
    skin: mul(base, config.appearance.skinTint),
    body: colour(top, '#5b6b7f'),
    legs: colour(bottom, '#2f3a4a'),
    hair: config.hair.styleId ? config.appearance.hairColor : mul(base, config.appearance.skinTint),
  };
}
