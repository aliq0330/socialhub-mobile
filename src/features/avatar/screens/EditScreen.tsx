import { useRouter, type Href } from 'expo-router';
import { Alert, View } from 'react-native';

import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, ErrorState, ListItem, LoadingState, Screen, Icon, type IconName } from '@/shared/components';

import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';

const createStyles = (t: Theme) => ({
  stage: { alignItems: 'center' as const, paddingVertical: t.spacing.md },
  list: { gap: t.spacing.sm },
  actions: { gap: t.spacing.md },
});

const SECTIONS: ReadonlyArray<{ title: string; subtitle: string; icon: IconName; href: Href }> = [
  { title: 'Character type', subtitle: 'Masculine or feminine base', icon: 'person-outline', href: '/avatar/type' },
  { title: 'Physical appearance', subtitle: 'Skin, body type, proportions', icon: 'body-outline', href: '/avatar/body' },
  { title: 'Hair & face', subtitle: 'Hair, eyes, brows, nose, lips', icon: 'happy-outline', href: '/avatar/face' },
  { title: 'Wardrobe', subtitle: 'Tops, bottoms, suits, dresses', icon: 'shirt-outline', href: '/avatar/wardrobe' },
  { title: 'Colours & accessories', subtitle: 'Hats, glasses, bags, jewellery', icon: 'color-palette-outline', href: '/avatar/colors' },
  { title: 'Saved looks', subtitle: 'Outfits you saved before', icon: 'bookmarks-outline', href: '/avatar/looks' },
];

/** Screen 10 of 10: edit avatar. A hub to change any part, then preview and save. */
export function AvatarEditScreen() {
  const styles = useStyles(createStyles);
  const router = useRouter();
  const editor = useAvatarEditor();

  if (editor.loading) return <Screen scroll={false}><LoadingState layout="list" count={4} /></Screen>;
  if (editor.loadError) return <Screen><ErrorState title="Could not load your avatar" onRetry={editor.retryLoad} /></Screen>;

  const confirmDiscard = () =>
    Alert.alert('Discard changes?', 'Your unsaved changes will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: editor.discard },
    ]);

  return (
    <Screen title="Edit avatar" headerRight={editor.dirty ? <Badge label="Unsaved" tone="warning" /> : undefined}>
      <Card>
        <View style={styles.stage}>
          <AvatarView config={editor.config} size={240} />
        </View>
      </Card>
      <View style={styles.list}>
        {SECTIONS.map((s) => (
          <Card key={s.title} padded={false} onPress={() => router.push(s.href)} accessibilityLabel={s.title}>
            <ListItem title={s.title} subtitle={s.subtitle} leading={<Icon name={s.icon} tone="accent" />} trailing={<Icon name="chevron-forward" tone="secondary" />} />
          </Card>
        ))}
      </View>
      <View style={styles.actions}>
        <Button label="Preview & save" icon="eye-outline" fullWidth onPress={() => router.push('/avatar/preview')} />
        {editor.dirty && !editor.isNew ? <Button label="Discard changes" variant="ghost" fullWidth onPress={confirmDiscard} /> : null}
      </View>
    </Screen>
  );
}
