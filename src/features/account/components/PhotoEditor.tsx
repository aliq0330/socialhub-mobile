import { useEffect } from 'react';
import { View } from 'react-native';

import { Button, Notice, ProgressBar, Text } from '@/shared/components';

import { useProfileImage } from '../hooks/useProfileImage';
import type { ImageKind, Profile } from '../types';

interface PhotoEditorProps {
  kind: ImageKind;
  profile: Profile;
  /** Reports the local preview so the parent can show it in the profile card. */
  onPreview: (uri: string | null) => void;
}

const LABELS: Record<ImageKind, { change: string; save: string; hint: string }> = {
  avatar: { change: 'Change profile photo', save: 'Save profile photo', hint: 'Square, up to 5 MB. JPEG, PNG or WebP.' },
  cover: { change: 'Change cover photo', save: 'Save cover photo', hint: 'Wide, up to 8 MB. JPEG, PNG or WebP.' },
};

/** Choose, preview and upload one profile image, with progress and errors. */
export function PhotoEditor({ kind, profile, onPreview }: PhotoEditorProps) {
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
            <View style={{ gap: 4 }} accessibilityLabel={`Uploading ${Math.round(image.progress * 100)} percent`}>
              <ProgressBar value={image.progress} height={6} />
              <Text variant="caption" tone="secondary">
                Uploading… {Math.round(image.progress * 100)}%
              </Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label={text.save} icon="cloud-upload-outline" fullWidth compact loading={image.uploading} onPress={() => void save()} />
            </View>
            <Button label="Cancel" variant="ghost" compact disabled={image.uploading} onPress={cancel} />
          </View>
        </View>
      ) : null}
      {image.error ? <Notice tone="error" message={image.error} /> : null}
      {image.status === 'done' ? <Notice tone="success" message="Photo updated." /> : null}
      <Text variant="caption" tone="muted">
        {text.hint}
      </Text>
    </View>
  );
}
