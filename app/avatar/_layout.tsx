import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation';
import { AvatarEditorProvider } from '@/features';
import { useT } from '@/core/i18n';

/** All avatar screens share one editor state, so going back and forth between steps loses nothing. */
export default function AvatarLayout() {
  const t = useT();
  const screenOptions = useStackScreenOptions();
  return (
    <AvatarEditorProvider>
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="index" options={{ title: t('common.shared.avatar') }} />
        <Stack.Screen name="type" options={{ title: t('navigation.avatarLayout.character') }} />
        <Stack.Screen name="body" options={{ title: t('common.shared.appearance') }} />
        <Stack.Screen name="face" options={{ title: t('common.shared.hairFace') }} />
        <Stack.Screen name="wardrobe" options={{ title: t('common.shared.wardrobe') }} />
        <Stack.Screen name="colors" options={{ title: t('common.shared.coloursAccessories') }} />
        <Stack.Screen name="preview" options={{ title: t('common.shared.preview') }} />
        <Stack.Screen name="save" options={{ title: t('navigation.avatarLayout.save') }} />
        <Stack.Screen name="looks" options={{ title: t('common.shared.savedLooks') }} />
        <Stack.Screen name="edit" options={{ title: t('common.shared.editAvatar') }} />
        <Stack.Screen name="creator" options={{ title: t('avatarCreator.ui.title'), headerShown: false, gestureEnabled: false }} />
      </Stack>
    </AvatarEditorProvider>
  );
}
