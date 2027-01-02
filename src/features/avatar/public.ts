// The surface other modules may import from avatar (e.g. world). Pure TypeScript with relative `.ts` imports, so it also runs
// under `node --test`. Everything else in this module is private. The boundary test (src/core/__tests__/moduleBoundaries.test.ts)
// fails if another module imports anything but `index` or `public`.
// The 3D avatar (creator) settings document: what every player is drawn with in the 3D rooms.
export { AVATAR_HEIGHT_CM, createDefaultCreatorConfig, normalizeCreatorConfig } from './creator3d/engine/config.ts';
export { IDLE_CLIP, avatarClip, clipPace } from './creator3d/engine/animations.ts';
/** Movements for two people, held at the same second for everybody (the wedding ceremony). */
export { PAIR_SECONDS, pairPlace, type PairClipId, type PairPlace, type PairRole } from './creator3d/engine/pairs.ts';
export { ARM_IN_ARM_PACE, PEN_REST, PEN_WAY, SIGNING } from './creator3d/engine/pairData.ts';
export { AVATAR_CLIPS, type AvatarClipId } from './creator3d/engine/types.ts';
export type { AvatarCreatorConfig, Sex as AvatarSex } from './creator3d/engine/types.ts';
/** The colour and length of each garment, for figures seen from afar. */
export { CLOTH_COLOURS } from './creator3d/engine/clothColours.ts';
export { coveredBy, wornHairColor } from './creator3d/engine/clothes.ts';
export { HAIR_COLORS } from './creator3d/engine/hairColor.ts';
export { SKIN_TONES } from './creator3d/engine/skin.ts';
/** The round picture of somebody from what their avatar wears. */
export { portraitOf } from './creator3d/engine/portrait.ts';
/** Where the eyes and the head joint of a face are in the rest pose (a game draws a mask there). */
export { landmarksFor } from './creator3d/engine/faceModels.ts';
