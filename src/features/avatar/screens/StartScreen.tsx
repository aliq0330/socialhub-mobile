import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Button, Card, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { useAvatarOnboarding } from '../hooks/useAvatarOnboarding';
import { AvatarView } from '../rendering/AvatarView';

const createStyles = (t: Theme) => ({
  stage: { alignItems: 'center' as const, paddingVertical: t.spacing.lg },
  actions: { gap: t.spacing.md },
});

/** Screen 1 of 10. Also the onboarding entry: first-time users can skip, and edit later from their profile. */
export function AvatarStartScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const editor = useAvatarEditor();
  const onboarding = useAvatarOnboarding();

  if (editor.loading) return <Screen scroll={false}><LoadingState layout="list" count={3} /></Screen>;
  if (editor.loadError) {
    return (
      <Screen>
        <ErrorState title="Could not load your avatar" message="Check your connection and try again." onRetry={editor.retryLoad} />
        <Button label="Not now" variant="ghost" fullWidth onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  const skip = () => {
    onboarding.skip();
    router.replace('/');
  };

  return (
    <Screen title={editor.isNew ? 'Create your avatar' : 'Your avatar'} subtitle="Build a character that looks like you, or like anyone you want to be.">
      <Card>
        <View style={styles.stage}>
          <AvatarView config={editor.config} size={260} />
        </View>
      </Card>
      {editor.hasDraft ? <Notice tone="info" title="Draft found" message="Your unfinished changes are kept on this device. Continue where you left off." /> : null}
      <View style={styles.actions}>
        <Button label={editor.isNew ? 'Start' : 'Edit avatar'} icon="color-palette-outline" fullWidth onPress={() => router.push(editor.isNew ? '/avatar/type' : '/avatar/edit')} />
        <Button label="Saved looks" icon="bookmarks-outline" variant="secondary" fullWidth onPress={() => router.push('/avatar/looks')} />
        {editor.isNew ? <Button label="Skip for now" variant="ghost" fullWidth onPress={skip} /> : <Button label="Close" variant="ghost" fullWidth onPress={() => router.back()} />}
      </View>
      {editor.isNew ? (
        <Text variant="caption" tone="secondary">
          You can create or change your avatar any time from your profile.
        </Text>
      ) : null}
    </Screen>
  );
}
