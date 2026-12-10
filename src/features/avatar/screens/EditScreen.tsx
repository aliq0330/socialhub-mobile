import { useRouter, type Href } from 'expo-router';
import { Alert, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, ErrorState, ListItem, LoadingState, Screen, Icon, type IconName } from '@/shared/components';

import { useAvatarEditor } from '../hooks/AvatarEditorContext';
import { AvatarView } from '../rendering/AvatarView';
import { translate, useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  stage: { alignItems: 'center' as const, paddingVertical: t.spacing.md },
  list: { gap: t.spacing.sm },
  actions: { gap: t.spacing.md },
});

const SECTIONS: ReadonlyArray<{ title: string; subtitle: string; icon: IconName; href: Href }> = [
  { get title() { return translate('avatar.editScreen.characterType'); }, get subtitle() { return translate('avatar.editScreen.masculineFeminineBase'); }, icon: 'person-outline', href: '/avatar/type' },
  { get title() { return translate('common.shared.physicalAppearance'); }, get subtitle() { return translate('avatar.editScreen.skinBodyTypeProportions'); }, icon: 'body-outline', href: '/avatar/body' },
  { get title() { return translate('common.shared.hairFace'); }, get subtitle() { return translate('avatar.editScreen.hairEyesBrowsNoseLips'); }, icon: 'happy-outline', href: '/avatar/face' },
  { get title() { return translate('common.shared.wardrobe'); }, get subtitle() { return translate('avatar.editScreen.topsBottomsSuitsDresses'); }, icon: 'shirt-outline', href: '/avatar/wardrobe' },
  { get title() { return translate('common.shared.coloursAccessories'); }, get subtitle() { return translate('avatar.editScreen.hatsGlassesBagsJewellery'); }, icon: 'color-palette-outline', href: '/avatar/colors' },
  { get title() { return translate('common.shared.savedLooks'); }, get subtitle() { return translate('avatar.editScreen.outfitsSavedBefore'); }, icon: 'bookmarks-outline', href: '/avatar/looks' },
];

/** Screen 10 of 10: edit avatar. A hub to change any part, then preview and save. */
export function AvatarEditScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const router = useRouter();
  const editor = useAvatarEditor();

  if (editor.loading) return <Screen scroll={false}><LoadingState layout="list" count={4} /></Screen>;
  if (editor.loadError) return <Screen><ErrorState title={t('common.shared.couldLoadAvatar')} onRetry={editor.retryLoad} /></Screen>;

  const confirmDiscard = () =>
    Alert.alert(t('avatar.avatarEditScreen.discardChanges'), t('avatar.avatarEditScreen.unsavedChangesLost'), [
      { text: t('avatar.avatarEditScreen.keepEditing'), style: 'cancel' },
      { text: t('avatar.avatarEditScreen.discard'), style: 'destructive', onPress: editor.discard },
    ]);

  return (
    <Screen title={t('common.shared.editAvatar')} headerRight={editor.dirty ? <Badge label={t('avatar.avatarEditScreen.unsaved')} tone="warning" /> : undefined}>
      <Card>
        <View style={styles.stage}>
          <AvatarView config={editor.config} size={240} />
        </View>
      </Card>
      <Card padded={false} onPress={() => router.push(ROUTES.avatarCreator)} accessibilityLabel={t('avatarCreator.ui.openCreator')}>
        <ListItem
          title={t('avatarCreator.ui.openCreator')}
          subtitle={t('avatarCreator.ui.openCreatorHint')}
          leading={<Icon name="cube-outline" tone="accent" />}
          trailing={<Badge label={t('avatarCreator.ui.previewBadge')} tone="info" />}
        />
      </Card>
      <View style={styles.list}>
        {SECTIONS.map((s) => (
          <Card key={s.title} padded={false} onPress={() => router.push(s.href)} accessibilityLabel={s.title}>
            <ListItem title={s.title} subtitle={s.subtitle} leading={<Icon name={s.icon} tone="accent" />} trailing={<Icon name="chevron-forward" tone="secondary" />} />
          </Card>
        ))}
      </View>
      <View style={styles.actions}>
        <Button label={t('avatar.avatarEditScreen.previewSave')} icon="eye-outline" fullWidth onPress={() => router.push('/avatar/preview')} />
        {editor.dirty && !editor.isNew ? <Button label={t('avatar.avatarEditScreen.discardChanges2')} variant="ghost" fullWidth onPress={confirmDiscard} /> : null}
      </View>
    </Screen>
  );
}
