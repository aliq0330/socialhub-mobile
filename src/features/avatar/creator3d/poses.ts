import type { AvatarClipId, Sex } from './engine/types.ts';
import { POSE_PICTURES } from './pictures';

/** The picture of a movement, as on the creator's cards. */
export const posePicture = (sex: Sex, clip: AvatarClipId): number => POSE_PICTURES[sex][clip];
