import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { useAvatarOnboarding } from '../hooks/useAvatarOnboarding';
import { AvatarView } from '../rendering/AvatarView';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  stage: { alignItems: 'center' as const, paddingVertical: t.spacing.lg },
  actions: { gap: t.spacing.md },
});

/** Screen 1 of 10. Also the onboarding entry: first-time users can skip, and edit later from their profile. */
export function AvatarStartScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const editor = useAvatarEditor();
  const onboarding = useAvatarOnboarding();

  if (editor.loading) return <Screen scroll={false}><LoadingState layout="list" count={3} /></Screen>;
  if (editor.loadError) {
    return (
      <Screen>
        <ErrorState title={t('common.shared.couldLoadAvatar')} message={t('common.shared.checkConnectionTryAgain')} onRetry={editor.retryLoad} />
        <Button label={t('avatar.avatarStartScreen.now')} variant="ghost" fullWidth onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const skip = () => {
    onboarding.skip();
    router.replace('/');
  };

  return (
    <Screen title={editor.isNew ? t('avatar.avatarStartScreen.createAvatar') : t('common.shared.avatar2')} subtitle={t('avatar.avatarStartScreen.buildCharacterLooksLikeLike')}>
      <Card>
        <View style={styles.stage}>
          <AvatarView config={editor.config} size={260} />
        </View>
      </Card>
      {editor.hasDraft ? <Notice tone="info" title={t('avatar.avatarStartScreen.draftFound')} message={t('avatar.avatarStartScreen.unfinishedChangesKeptDeviceContinue')} /> : null}
      <View style={styles.actions}>
        <Button label={editor.isNew ? t('avatar.avatarStartScreen.start') : t('common.shared.editAvatar')} icon="color-palette-outline" fullWidth onPress={() => router.push(editor.isNew ? '/avatar/type' : '/avatar/edit')} />
        <Button label={t('common.shared.savedLooks')} icon="bookmarks-outline" variant="secondary" fullWidth onPress={() => router.push('/avatar/looks')} />
        {editor.isNew ? <Button label={t('avatar.avatarStartScreen.skipNow')} variant="ghost" fullWidth onPress={skip} /> : <Button label={t('common.shared.close')} variant="ghost" fullWidth onPress={() => router.back()} />}
      </View>
      {editor.isNew ? (
        <Text variant="caption" tone="secondary">
          {t('avatar.avatarStartScreen.createChangeAvatarAnyTime')}</Text>
      ) : null}
    </Screen>
  );
}
