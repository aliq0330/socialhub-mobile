import { useRouter } from 'expo-router';
import { Alert, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, EmptyState, ErrorState, LoadingState, Screen, Text } from '@/shared/components';

import { applyLook } from '../domain/avatarLogic';
import type { SavedLook } from '../domain/types';
import { useRemoveLook, useSavedLooks } from '../hooks/avatarQueries';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';
import { formatDate, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.lg },
  info: { flex: 1, gap: t.spacing.xs },
  actions: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
});

/** Screen 9 of 10: saved looks. Applying one changes only the outfit, never the body or face. */
export function AvatarLooksScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const editor = useAvatarEditor();
  const looks = useSavedLooks();
  const remove = useRemoveLook();

  const apply = (look: SavedLook) => {
    const result = applyLook(editor.config, look);
    editor.replace(result.config);
    router.push('/avatar/preview');
  };

  const confirmRemove = (look: SavedLook) =>
    Alert.alert(t('avatar.avatarLooksScreen.deleteLook'), t('avatar.avatarLooksScreen.removed', { name: look.name }), [
      { text: t('common.shared.cancel'), style: 'cancel' },
      { text: t('avatar.avatarLooksScreen.delete'), style: 'destructive', onPress: () => remove.mutate(look.id) },
    ]);

  return (
    <Screen title={t('common.shared.savedLooks')} subtitle={t('avatar.avatarLooksScreen.goBackOutfitSavedBefore')}>
      {looks.isPending ? <LoadingState layout="list" count={3} /> : null}
      {looks.isError ? <ErrorState title={t('avatar.avatarLooksScreen.couldLoadLooks')} message={t('common.shared.checkConnectionTryAgain')} onRetry={() => void looks.refetch()} /> : null}
      {looks.data && looks.data.length === 0 ? (
        <EmptyState icon="bookmarks-outline" title={t('avatar.avatarLooksScreen.savedLooksYet')} description={t('avatar.avatarLooksScreen.saveOutfitLastStepAppear')} actionLabel={t('common.shared.editAvatar')} onAction={() => router.push('/avatar/edit')} />
      ) : null}
      {looks.data?.map((look) => (
        <Card key={look.id}>
          <View style={styles.row}>
            <AvatarView config={applyLook(editor.config, look).config} size={110} framing="full" label={t('avatar.avatarLooksScreen.look', { name: look.name })} />
            <View style={styles.info}>
              <Text variant="subheading" numberOfLines={2}>
                {look.name}
              </Text>
              <Text variant="caption" tone="secondary">
                {formatDate(look.createdAt, 'medium')}
              </Text>
              <View style={styles.actions}>
                <Button label={t('avatar.avatarLooksScreen.wear')} compact icon="shirt-outline" onPress={() => apply(look)} />
                <Button label={t('avatar.avatarLooksScreen.delete')} compact variant="ghost" icon="trash-outline" onPress={() => confirmRemove(look)} />
              </View>
            </View>
          </View>
        </Card>
      ))}
      {remove.isError ? <Text variant="caption" tone="secondary">{t('avatar.avatarLooksScreen.lookCouldDeletedTryAgain')}</Text> : null}
    </Screen>
  );
}
