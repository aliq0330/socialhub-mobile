import { AVATAR_HEIGHT_CM, CLOTH_COLOURS, coveredBy, createDefaultCreatorConfig, HAIR_COLORS, IDLE_CLIP, SKIN_TONES, wornHairColor, type AvatarClipId, type AvatarCreatorConfig } from '../../../avatar/public.ts';
import { EMOTE_CLIP, type PlayerAnimation } from '../../../../shared/venue/emotes.ts';
import type { MovementState } from '../../engine/types.ts';

import type { StandInColours } from './standIn.ts';

/**
 * Pure helpers for drawing players with their 3D avatars (the app's man and woman) in a 3D room: which animation clip a player's
 * state plays, the default avatar of someone without one, and the colours of the light stand-in used far away or while loading.
 */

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

const SKIN = '#f0b99c';
const BRIEFS = '#17171a';

/** The far-away stand-in wears what the person wears: the colour of each garment and how far its sleeves and legs go. Nothing on: peach skin and black briefs, like the two avatars. */
export function standInColors(config: AvatarCreatorConfig): StandInColours {
  let c = dressed.get(config);
  if (!c) dressed.set(config, (c = dress(config)));
  return c;
}
const dressed = new WeakMap<AvatarCreatorConfig, StandInColours>();

function dress(config: AvatarCreatorConfig): StandInColours {
  const of = (id: keyof typeof CLOTH_COLOURS | undefined) => (id ? { colour: `#${CLOTH_COLOURS[id].slice(0, 6)}`, reach: Number(CLOTH_COLOURS[id][6]) } : null);
  const skin = config.skinTone ? SKIN_TONES[config.skinTone] : SKIN;
  const covered = coveredBy(config.top);
  const top = of(config.top);
  // a one-piece garment goes down to the feet
  const bottom = covered.includes('bottom') && top ? { colour: top.colour, reach: 2 } : of(config.bottom);
  const shoes = covered.includes('shoes') && top ? top : of(config.shoes);
  const dyed = wornHairColor(config);
  const hair = covered.includes('hair') && top ? top : dyed ? { colour: HAIR_COLORS[dyed][0] } : of(config.hair);
  return {
    skin, body: top?.colour ?? skin, sleeves: top?.reach ?? 0, legs: bottom?.colour ?? BRIEFS, trousers: bottom?.reach ?? 0, shoes: shoes?.colour ?? skin, hair: hair?.colour ?? skin,
  };
}

/** Standing height of an avatar in metres (fixed per sex). */
export function avatarHeightM(config: Pick<AvatarCreatorConfig, 'sex'>): number {
  return AVATAR_HEIGHT_CM[config.sex] / 100;
}
