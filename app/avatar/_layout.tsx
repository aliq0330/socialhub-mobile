import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation';
import { useT } from '@/core/i18n';

/** The avatar section: the 3D creator (full screen, closes only with X). `/avatar` redirects to it. */
export default function AvatarLayout() {
  const t = useT();
  const screenOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="creator" options={{ title: t('avatarCreator.ui.title'), headerShown: false, gestureEnabled: false }} />
    </Stack>
  );
}
