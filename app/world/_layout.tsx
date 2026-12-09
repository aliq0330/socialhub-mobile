import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation';

export default function WorldLayout() {
  const screenOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ title: 'Virtual world' }} />
      <Stack.Screen name="venue/[id]" options={{ title: 'Place' }} />
      <Stack.Screen name="rooms/[venueId]" options={{ title: 'Active rooms' }} />
      <Stack.Screen name="create/[venueId]" options={{ title: 'Create a room' }} />
      <Stack.Screen name="join/[roomId]" options={{ title: 'Join room' }} />
      {/* The world itself is full screen with its own controls. */}
      <Stack.Screen name="room/[roomId]" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="events/index" options={{ title: 'Events' }} />
      <Stack.Screen name="events/new" options={{ title: 'New event' }} />
      <Stack.Screen name="event/[id]" options={{ title: 'Event' }} />
    </Stack>
  );
}
