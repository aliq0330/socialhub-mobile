/**
 * The faces an avatar can have (pure). A face (`assets/avatars/faces/<id>.glb`, built by `tools/avatars/faces/`) is a skinned mesh that
 * takes the place of the front of one body's head: its border lies on the body's own vertices and it hides the body triangles under it, so
 * the skull, ears, neck, hair, clothes and every clip stay as they are. The face settings (`face.ts`) work on it with its own landmarks.
 */
import { withoutClothes } from './clothes.ts';
import { FACE_LANDMARKS, type FaceLandmarks } from './faceLandmarks.ts';
import { FACE_MODEL_LANDMARKS } from './faceModelLandmarks.ts';
import { FACE_IDS, type AvatarCreatorConfig, type FaceId, type Sex } from './types.ts';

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

/** The other body: garments and face models are made for one body, so none follows; the wings, the animation, the sliders and the colours do. */
export function withSex(config: AvatarCreatorConfig, sex: Sex): AvatarCreatorConfig {
  if (config.sex === sex) return config;
  const { faceId: _face, ...rest } = withoutClothes(config);
  return { ...rest, sex };
}
