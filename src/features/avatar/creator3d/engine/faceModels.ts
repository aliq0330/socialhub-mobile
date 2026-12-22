/**
 * The faces an avatar can have (pure). A face is a whole head (`assets/avatars/heads/<id>.glb`, built by `tools/avatars/heads/`) whose neck
 * goes down inside the collar of the body (`assets/avatars/bodies/<sex>.glb`), so clothes, hair and every clip stay as they are. The face
 * settings (`face.ts`) work on it with its own landmarks.
 */
import { FACE_LANDMARKS, type FaceLandmarks } from './faceLandmarks.ts';
import { FACE_MODEL_LANDMARKS } from './faceModelLandmarks.ts';
import { FACE_IDS, type FaceId, type Sex } from './types.ts';

/** The body a face was made for (every id starts with it). */
export function faceSexOf(id: FaceId): Sex {
  return id.startsWith('female_') ? 'female' : 'male';
}

/** The faces made for this body (the face it was made with is not in the list: it has no id). */
export function facesFor(sex: Sex): readonly FaceId[] {
  return FACE_IDS.filter((id) => faceSexOf(id) === sex);
}

export function isFaceFor(id: unknown, sex: Sex): id is FaceId {
  return typeof id === 'string' && (FACE_IDS as readonly string[]).includes(id) && faceSexOf(id as FaceId) === sex;
}

/** Where the features of the face shown are. */
export function landmarksFor(sex: Sex, faceId?: FaceId): FaceLandmarks {
  return faceId ? FACE_MODEL_LANDMARKS[faceId] : FACE_LANDMARKS[sex];
}
