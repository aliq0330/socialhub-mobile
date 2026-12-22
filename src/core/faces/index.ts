/** Which of the two avatar faces a person has, for the round pictures in lists. The avatar module registers how to read it. */
import { createPersonCache, type PersonLoader } from '../personCache';

export type FaceSex = 'female' | 'male';
export type FaceLoader = PersonLoader<FaceSex>;

const cache = createPersonCache<FaceSex>();

export const registerFaceLoader = cache.register;
/** Remember a face that is already known (my own avatar right after saving it). */
export const rememberFace = cache.remember;
export const useFaceSex = cache.useOf;
