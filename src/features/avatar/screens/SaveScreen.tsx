import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, Notice, Text, TextField } from '@/shared/components';

import { StepScreen } from '../components/StepScreen';
import { snapshotLook } from '../domain/avatarLogic';
import { useSaveLook } from '../hooks/avatarQueries';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';

const createStyles = (t: Theme) => ({
  thumb: { alignItems: 'center' as const, padding: t.spacing.md, backgroundColor: t.colors.surface, borderRadius: t.radius.lg },
  stack: { gap: t.spacing.md },
});

/** Screen 8 of 10: save. The avatar is stored first; the preview image is a best-effort extra. */
export function AvatarSaveScreen() {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const editor = useAvatarEditor();
  const saveLook = useSaveLook();
  const [message, setMessage] = useState<{ tone: 'error' | 'success' | 'warning'; text: string } | null>(null);
  const [lookName, setLookName] = useState('');

  const onSave = async () => {
    setMessage(null);
    const outcome = await editor.save();
    if (!outcome.ok) {
      setMessage({
        tone: 'error',
        text: outcome.code === 'network' ? 'No connection. Your avatar is kept on this device as a draft: tap Save again when you are online.' : outcome.message,
      });
      return;
    }
    setMessage({
      tone: outcome.thumbnailSaved ? 'success' : 'warning',
      text: outcome.thumbnailSaved ? 'Avatar saved.' : 'Avatar saved. The preview image could not be updated this time; it will refresh on the next save.',
    });
  };

  const onSaveLook = async () => {
    const name = lookName.trim();
    if (name.length === 0) return;
    try {
      await saveLook.mutateAsync({ name, look: snapshotLook(editor.config), configVersion: editor.config.schemaVersion });
      setLookName('');
      setMessage({ tone: 'success', text: `Outfit “${name}” saved to your looks.` });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'The outfit could not be saved.' });
    }
  };

  const done = message?.tone === 'success' || message?.tone === 'warning';
  return (
    <StepScreen
      title="Save your avatar"
      hint="This also becomes the picture others see next to your profile."
      noStage
      footer={
        <>
          <View style={{ flex: 1 }}>
            <Button label="Back" variant="secondary" icon="chevron-back" fullWidth onPress={() => router.back()} />
          </View>
          <View style={{ flex: 1 }}>
            {done ? (
              <Button label="Done" icon="checkmark" fullWidth onPress={() => router.dismissAll()} />
            ) : (
              <Button label="Save avatar" icon="save-outline" fullWidth loading={editor.saving} onPress={() => void onSave()} />
            )}
          </View>
        </>
      }
    >
      <View style={styles.thumb}>
        {/* The preview image is captured from this view. collapsable={false} keeps it a real native view on Android. */}
        <View ref={editor.captureRef} collapsable={false} style={{ backgroundColor: colors.surfaceSecondary, borderRadius: 12, padding: 8 }}>
          <AvatarView config={editor.config} size={200} framing="bust" />
        </View>
      </View>
      {message ? <Notice tone={message.tone} message={message.text} /> : null}
      {!editor.dirty && !done ? <Notice tone="info" message="No changes since your last save." /> : null}

      <Card>
        <View style={styles.stack}>
          <Text variant="subheading">Also keep this outfit</Text>
          <Text variant="caption" tone="secondary">
            Saved outfits let you switch looks later without losing this one.
          </Text>
          <TextField label="Outfit name" value={lookName} onChangeText={setLookName} maxLength={40} placeholder="e.g. Wedding day" returnKeyType="done" />
          <Button label="Save outfit" variant="secondary" icon="bookmark-outline" loading={saveLook.isPending} disabled={lookName.trim().length === 0} fullWidth onPress={() => void onSaveLook()} />
        </View>
      </Card>
    </StepScreen>
  );
}
