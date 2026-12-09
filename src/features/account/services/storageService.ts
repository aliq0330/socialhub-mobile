import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { ImageKind, PickedImage, ServiceSource, UploadedImage } from '../types/index.ts';

export interface UploadImageInput {
  kind: ImageKind;
  userId: string;
  image: PickedImage;
  /** 0..1. Called as bytes are sent. Not called by implementations that cannot measure it. */
  onProgress?: (fraction: number) => void;
}

export interface StorageService {
  readonly source: ServiceSource;
  /** Validates type and size, then uploads to `<bucket>/<user id>/<unique file>`. */
  uploadImage(input: UploadImageInput): Promise<ServiceResult<UploadedImage>>;
  /** Removes an earlier upload. Only paths inside the user's own folder are accepted. */
  deleteImage(input: { kind: ImageKind; userId: string; path: string }): Promise<ServiceResult<true>>;
  /** Extracts the bucket path from a public URL of this project, or `null` if it is not one of ours. */
  pathFromPublicUrl(kind: ImageKind, url: string | null): string | null;
}

export const BUCKETS: Record<ImageKind, string> = {
  avatar: 'avatars',
  cover: 'profile-covers',
};
