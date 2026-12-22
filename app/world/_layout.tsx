import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation';
import { useT } from '@/core/i18n';

export default function WorldLayout() {
  const t = useT();
  const screenOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="venue/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="rooms/[venueId]" options={{ title: t('common.shared.activeRooms') }} />
      <Stack.Screen name="create/[venueId]" options={{ title: t('common.shared.createRoom') }} />
      <Stack.Screen name="code" options={{ title: t('multiplayer.codeScreen.header') }} />
      <Stack.Screen name="join/[roomId]" options={{ title: t('common.shared.joinRoom') }} />
      {/* The world itself is full screen with its own controls. */}
      <Stack.Screen name="room/[roomId]" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="credits" options={{ title: t('multiplayer.credits.title') }} />
      <Stack.Screen name="events/index" options={{ title: t('common.shared.events') }} />
      <Stack.Screen name="events/new" options={{ title: t('navigation.worldLayout.newEvent') }} />
      <Stack.Screen name="event/[id]" options={{ title: t('common.shared.event') }} />
    </Stack>
  );
}
