/** The round pictures of people in lists: the face, the hair and the top of their own avatar, as pictures laid over each other. The avatar module registers how to read it. */
import { createPersonCache, type PersonLoader } from '../personCache';

/** One picture of the pack `PORTRAIT_PACKS` (assets/avatars/portraits), the lowest first. `tint`: only its shape counts, drawn in this colour. */
export interface PortraitLayer {
  file: string;
  tint?: string;
}
export type Portrait = readonly PortraitLayer[];
export type FaceLoader = PersonLoader<Portrait>;

const cache = createPersonCache<Portrait>();

export const registerFaceLoader = cache.register;
/** Remember a portrait that is already known (my own avatar right after saving it). */
export const rememberFace = cache.remember;
export const usePortraitOf = cache.useOf;
