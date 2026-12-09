import { useRouter } from 'expo-router';
import { Alert, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, EmptyState, ErrorState, LoadingState, Screen, Text } from '@/shared/components';

import { applyLook } from '../domain/avatarLogic';
import type { SavedLook } from '../domain/types';
import { useRemoveLook, useSavedLooks } from '../hooks/avatarQueries';
import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.lg },
  info: { flex: 1, gap: t.spacing.xs },
  actions: { flexDirection: 'row' as const, gap: t.spacing.sm, flexWrap: 'wrap' as const },
});

/** Screen 9 of 10: saved looks. Applying one changes only the outfit, never the body or face. */
export function AvatarLooksScreen() {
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
    Alert.alert('Delete this look?', `“${look.name}” will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate(look.id) },
    ]);

  return (
    <Screen title="Saved looks" subtitle="Go back to an outfit you saved before.">
      {looks.isPending ? <LoadingState layout="list" count={3} /> : null}
      {looks.isError ? <ErrorState title="Could not load your looks" message="Check your connection and try again." onRetry={() => void looks.refetch()} /> : null}
      {looks.data && looks.data.length === 0 ? (
        <EmptyState icon="bookmarks-outline" title="No saved looks yet" description="Save an outfit from the last step and it will appear here." actionLabel="Edit avatar" onAction={() => router.push('/avatar/edit')} />
      ) : null}
      {looks.data?.map((look) => (
        <Card key={look.id}>
          <View style={styles.row}>
            <AvatarView config={applyLook(editor.config, look).config} size={110} framing="full" label={`Look ${look.name}`} />
            <View style={styles.info}>
              <Text variant="subheading" numberOfLines={2}>
                {look.name}
              </Text>
              <Text variant="caption" tone="secondary">
                {new Date(look.createdAt).toLocaleDateString()}
              </Text>
              <View style={styles.actions}>
                <Button label="Wear" compact icon="shirt-outline" onPress={() => apply(look)} />
                <Button label="Delete" compact variant="ghost" icon="trash-outline" onPress={() => confirmRemove(look)} />
              </View>
            </View>
          </View>
        </Card>
      ))}
      {remove.isError ? <Text variant="caption" tone="secondary">The look could not be deleted. Try again.</Text> : null}
    </Screen>
  );
}
