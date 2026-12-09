import { useEffect } from 'react';
import { View } from 'react-native';

import { Button, Notice, ProgressBar, Text } from '@/shared/components';

import { useProfileImage } from '../hooks/useProfileImage';
import type { ImageKind, Profile } from '../types';
import { translate, useT } from '@/core/i18n';

interface PhotoEditorProps {
  kind: ImageKind;
  profile: Profile;
  /** Reports the local preview so the parent can show it in the profile card. */
  onPreview: (uri: string | null) => void;
}

const LABELS: Record<ImageKind, { change: string; save: string; hint: string }> = {
  avatar: { get change() { return translate('profile.photoEditor.changeProfilePhoto'); }, get save() { return translate('profile.photoEditor.saveProfilePhoto'); }, get hint() { return translate('profile.photoEditor.squareUp5MBJPEG'); } },
  cover: { get change() { return translate('profile.photoEditor.changeCoverPhoto'); }, get save() { return translate('profile.photoEditor.saveCoverPhoto'); }, get hint() { return translate('profile.photoEditor.wideUp8MBJPEG'); } },
};

/** Choose, preview and upload one profile image, with progress and errors. */
export function PhotoEditor({ kind, profile, onPreview }: PhotoEditorProps) {
  const t = useT();
  const image = useProfileImage(kind);
  const text = LABELS[kind];

  const choose = async () => {
    await image.choose();
  };
  const cancel = () => {
    image.discard();
    onPreview(null);
  };
  const save = async () => {
    const saved = await image.upload(profile);
    if (saved) onPreview(null);
  };

  // Mirror the chosen file as a preview until it is saved or discarded.
  const previewUri = image.picked?.uri ?? null;
  useEffect(() => {
    onPreview(previewUri);
  }, [previewUri, onPreview]);

  return (
    <View style={{ gap: 8 }}>
      {image.status === 'idle' || image.status === 'done' || (image.status === 'error' && !image.picked) ? (
        <Button label={text.change} icon="image-outline" variant="secondary" fullWidth compact onPress={() => void choose()} />
      ) : null}
      {image.picked ? (
        <View style={{ gap: 8 }}>
          {image.uploading ? (
            <View style={{ gap: 4 }} accessibilityLabel={t('profile.photoEditor.uploadingPercent', { percent: Math.round(image.progress * 100) })}>
              <ProgressBar value={image.progress} height={6} />
              <Text variant="caption" tone="secondary">
                {t('profile.photoEditor.uploading', { percent: Math.round(image.progress * 100) })}
              </Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label={text.save} icon="cloud-upload-outline" fullWidth compact loading={image.uploading} onPress={() => void save()} />
            </View>
            <Button label={t('common.shared.cancel')} variant="ghost" compact disabled={image.uploading} onPress={cancel} />
          </View>
        </View>
      ) : null}
      {image.error ? <Notice tone="error" message={image.error} /> : null}
      {image.status === 'done' ? <Notice tone="success" message={t('profile.photoEditor.photoUpdated')} /> : null}
      <Text variant="caption" tone="muted">
        {text.hint}
      </Text>
    </View>
  );
}
