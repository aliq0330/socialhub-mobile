import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';

import { PHOTO_SIDE, preparePhoto } from '@/shared/media';

import { accountServices } from '../services';
import type { ImageKind, PickedImage, Profile } from '../types';
import { validateImage } from '../validation';

import { useCurrentUserId } from './useAuth';
import { useUpdateProfile } from './useAccountData';
import { translate } from '../../../core/i18n/translate.ts';

function guessMimeType(uri: string): string | null {
  const ext = uri.split('?')[0]?.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  return null;
}

export type ImageStatus = 'idle' | 'picked' | 'uploading' | 'done' | 'error';

/**
 * Pick a photo, preview it, and upload it as the profile avatar or cover.
 * The new URL is saved on the profile first; the previous file is deleted afterwards (best effort),
 * so a failed upload never leaves the profile pointing at nothing.
 */
export function useProfileImage(kind: ImageKind) {
  const userId = useCurrentUserId();
  const updateProfile = useUpdateProfile();
  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [status, setStatus] = useState<ImageStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const choose = useCallback(async () => {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: kind === 'avatar' ? [1, 1] : [3, 1],
        quality: 0.8,
        exif: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      const mime = asset.mimeType ?? guessMimeType(asset.uri);
      const made = mime ? await preparePhoto({ uri: asset.uri, mime, size: asset.fileSize ?? 0, width: asset.width, height: asset.height }, kind === 'avatar' ? PHOTO_SIDE.face : PHOTO_SIDE.cover) : null;
      const image: PickedImage = { uri: made?.uri ?? asset.uri, mimeType: made?.mime ?? null, sizeBytes: made?.size || asset.fileSize || null };
      const problem = validateImage(image, kind);
      if (problem) {
        setPicked(null);
        setStatus('error');
        setError(problem);
        return;
      }
      setPicked(image);
      setStatus('picked');
      setProgress(0);
    } catch {
      setStatus('error');
      setError(translate('profile.useProfileImage.couldOpenPhotosCheckSocialHub'));
    }
  }, [kind]);

  const discard = useCallback(() => {
    setPicked(null);
    setStatus('idle');
    setProgress(0);
    setError(null);
  }, []);

  const upload = useCallback(
    async (current: Profile | null | undefined): Promise<boolean> => {
      if (!picked || !userId) return false;
      setStatus('uploading');
      setProgress(0);
      setError(null);
      const uploaded = await accountServices.storage.uploadImage({ kind, userId, image: picked, onProgress: setProgress });
      if (!uploaded.ok) {
        setStatus('error');
        setError(uploaded.error.message);
        return false;
      }
      const previousUrl = kind === 'avatar' ? current?.avatarUrl : current?.coverUrl;
      try {
        await updateProfile.mutateAsync(kind === 'avatar' ? { avatarUrl: uploaded.value.publicUrl } : { coverUrl: uploaded.value.publicUrl });
      } catch (cause) {
        // Do not leave an orphan file behind when the profile could not be updated.
        void accountServices.storage.deleteImage({ kind, userId, path: uploaded.value.path });
        setStatus('error');
        setError(cause instanceof Error ? cause.message : translate('profile.useProfileImage.photoCouldSaved'));
        return false;
      }
      const oldPath = accountServices.storage.pathFromPublicUrl(kind, previousUrl ?? null);
      if (oldPath && oldPath !== uploaded.value.path) void accountServices.storage.deleteImage({ kind, userId, path: oldPath });
      setPicked(null);
      setStatus('done');
      return true;
    },
    [kind, picked, userId, updateProfile],
  );

  return { picked, status, progress, error, choose, discard, upload, uploading: status === 'uploading' };
}
