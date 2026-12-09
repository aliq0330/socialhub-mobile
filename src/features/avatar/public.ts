// The surface other modules may import from avatar (e.g. world). Pure TypeScript with relative `.ts` imports, so it also runs
// under `node --test`. Everything else in this module is private. The boundary test (src/core/__tests__/moduleBoundaries.test.ts)
// fails if another module imports anything but `index` or `public`.
export { AVATAR_CATALOG } from './catalog/catalog.ts';
export {
  createDefaultAvatar,
  equipItem,
  findColor,
  getItem,
  normalizeAvatarConfig,
  paletteFor,
  resolveVisibleOutfit,
  rowToConfig,
  updateHair,
  updateSkin,
  validateAvatarConfig,
} from './domain/avatarLogic.ts';
export type { AvatarConfig } from './domain/types.ts';
export type { AvatarRow } from './types/index.ts';
