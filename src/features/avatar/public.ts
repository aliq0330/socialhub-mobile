// The surface other modules may import from avatar (e.g. world). Pure TypeScript with relative `.ts` imports, so it also runs
// under `node --test`. Everything else in this module is private. The boundary test (src/core/__tests__/moduleBoundaries.test.ts)
// fails if another module imports anything but `index` or `public`.
// The 3D avatar (creator) settings document: what every player is drawn with in the 3D rooms.
export { createDefaultCreatorConfig, normalizeCreatorConfig } from './creator3d/engine/config.ts';
export type { AvatarCreatorConfig, Sex as AvatarSex } from './creator3d/engine/types.ts';
