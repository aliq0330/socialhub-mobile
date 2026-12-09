import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { bootstrapModules } from '@/core/bootstrap';
import { useStackScreenOptions } from '@/core/navigation';
import { AppProviders } from '@/core/providers/AppProviders';
import { useTheme } from '@/core/theme';

// Register feature modules once, before the first render.
bootstrapModules();

function RootStack() {
  const { isDark } = useTheme();
  const screenOptions = useStackScreenOptions();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="events" options={{ title: 'Events' }} />
        <Stack.Screen name="games" options={{ title: 'Games' }} />
        <Stack.Screen name="communities" options={{ title: 'Communities' }} />
        <Stack.Screen name="voice-rooms" options={{ title: 'Voice rooms' }} />
        <Stack.Screen name="room/[id]" options={{ title: 'Room' }} />
        <Stack.Screen name="venues" options={{ title: 'Virtual places' }} />
        <Stack.Screen name="venue/[id]" options={{ title: 'Venue' }} />
        <Stack.Screen name="venue-room/[roomId]" options={{ title: 'Room' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <RootStack />
    </AppProviders>
  );
}
