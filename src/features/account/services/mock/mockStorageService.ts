import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import type { ImageKind, UploadedImage } from '../../types/index.ts';
import { validateImage } from '../../validation.ts';
import { BUCKETS, type StorageService, type UploadImageInput } from '../storageService.ts';

/**
 * Demo mode has no Storage. The chosen photo stays a local file reference that is valid
 * for this session only, and nothing is uploaded anywhere.
 */
export class MockStorageService implements StorageService {
  readonly source = 'mock' as const;

  uploadImage({ kind, image, onProgress }: UploadImageInput): Promise<ServiceResult<UploadedImage>> {
    const problem = validateImage(image, kind);
    if (problem) return Promise.resolve(fail('invalid_image', problem));
    onProgress?.(1);
    return Promise.resolve(ok({ bucket: BUCKETS[kind], path: image.uri, publicUrl: image.uri }));
  }

  deleteImage(_input: { kind: ImageKind; userId: string; path: string }): Promise<ServiceResult<true>> {
    return Promise.resolve(ok(true as const));
  }

  pathFromPublicUrl(_kind: ImageKind, _url: string | null): string | null {
    return null;
  }
}
