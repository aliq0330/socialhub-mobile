import { Stack } from 'expo-router';

import { useT } from '@/core/i18n';
import { useStackScreenOptions } from '@/core/navigation';

export default function HomesLayout() {
  const t = useT();
  const options = useStackScreenOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: t('homes.hub.title') }} />
      {/* The builder fills the screen and has its own controls. */}
      <Stack.Screen name="edit" options={{ headerShown: false, gestureEnabled: false }} />
    </Stack>
  );
}
