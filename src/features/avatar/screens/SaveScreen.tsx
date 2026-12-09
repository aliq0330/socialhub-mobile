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
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  thumb: { alignItems: 'center' as const, padding: t.spacing.md, backgroundColor: t.colors.surface, borderRadius: t.radius.lg },
  stack: { gap: t.spacing.md },
});

/** Screen 8 of 10: save. The avatar is stored first; the preview image is a best-effort extra. */
export function AvatarSaveScreen() {
  const t = useT();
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
        text: outcome.code === 'network' ? t('avatar.avatarSaveScreen.connectionAvatarKeptDeviceDraft') : outcome.message,
      });
      return;
    }
    setMessage({
      tone: outcome.thumbnailSaved ? 'success' : 'warning',
      text: outcome.thumbnailSaved ? t('avatar.avatarSaveScreen.avatarSaved') : t('avatar.avatarSaveScreen.avatarSavedPreviewImageCould'),
    });
  };

  const onSaveLook = async () => {
    const name = lookName.trim();
    if (name.length === 0) return;
    try {
      await saveLook.mutateAsync({ name, look: snapshotLook(editor.config), configVersion: editor.config.schemaVersion });
      setLookName('');
      setMessage({ tone: 'success', text: t('avatar.avatarSaveScreen.outfitSavedLooks', { name }) });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : t('avatar.avatarSaveScreen.outfitCouldSaved') });
    }
  };

  const done = message?.tone === 'success' || message?.tone === 'warning';
  return (
    <StepScreen
      title={t('avatar.avatarSaveScreen.saveAvatar')}
      hint={t('avatar.avatarSaveScreen.alsoBecomesPictureOthersSee')}
      noStage
      footer={
        <>
          <View style={{ flex: 1 }}>
            <Button label={t('common.shared.back')} variant="secondary" icon="chevron-back" fullWidth onPress={() => router.back()} />
          </View>
          <View style={{ flex: 1 }}>
            {done ? (
              <Button label={t('avatar.avatarSaveScreen.done')} icon="checkmark" fullWidth onPress={() => router.dismissAll()} />
            ) : (
              <Button label={t('avatar.avatarSaveScreen.saveAvatar2')} icon="save-outline" fullWidth loading={editor.saving} onPress={() => void onSave()} />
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
      {!editor.dirty && !done ? <Notice tone="info" message={t('avatar.avatarSaveScreen.changesSinceLastSave')} /> : null}

      <Card>
        <View style={styles.stack}>
          <Text variant="subheading">{t('avatar.avatarSaveScreen.alsoKeepOutfit')}</Text>
          <Text variant="caption" tone="secondary">
            {t('avatar.avatarSaveScreen.savedOutfitsLetSwitchLooks')}</Text>
          <TextField label={t('avatar.avatarSaveScreen.outfitName')} value={lookName} onChangeText={setLookName} maxLength={40} placeholder={t('avatar.avatarSaveScreen.eGWeddingDay')} returnKeyType="done" />
          <Button label={t('avatar.avatarSaveScreen.saveOutfit')} variant="secondary" icon="bookmark-outline" loading={saveLook.isPending} disabled={lookName.trim().length === 0} fullWidth onPress={() => void onSaveLook()} />
        </View>
      </Card>
    </StepScreen>
  );
}
