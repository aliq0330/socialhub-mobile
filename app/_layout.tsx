import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { bootstrapModules } from '@/core/bootstrap';
import { useStackScreenOptions } from '@/core/navigation';
import { AppProviders } from '@/core/providers/AppProviders';
import { useTheme } from '@/core/theme';
import { AuthErrorScreen, AuthLoadingScreen, useAccountRuntime, useAuthState, usePresenceHeartbeat } from '@/features';

// Register feature modules once, before the first render.
bootstrapModules();

function RootStack() {
  const { isDark } = useTheme();
  const screenOptions = useStackScreenOptions();
  const { status } = useAuthState();
  // Starts the session check, keeps token refresh in step with the app state, mirrors the profile.
  useAccountRuntime();
  // Lets friends see you as online (only if you allow it in privacy settings).
  usePresenceHeartbeat();

  // Never guess: show a loading screen until the stored session has been checked.
  if (status === 'loading') return <AuthLoadingScreen />;
  if (status === 'error') return <AuthErrorScreen />;

  const inApp = status === 'signedIn' || status === 'demo';
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={screenOptions}>
        {/* Every screen of the app lives behind this guard: signed-out users cannot reach them. */}
        <Stack.Protected guard={inApp}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="events" options={{ title: 'Events' }} />
          <Stack.Screen name="games" options={{ title: 'Games' }} />
          <Stack.Screen name="communities" options={{ title: 'Communities' }} />
          <Stack.Screen name="voice-rooms" options={{ title: 'Voice rooms' }} />
          <Stack.Screen name="room/[id]" options={{ title: 'Room' }} />
          <Stack.Screen name="venues" options={{ title: 'Virtual places' }} />
          <Stack.Screen name="venue/[id]" options={{ title: 'Venue' }} />
          <Stack.Screen name="venue-room/[roomId]" options={{ title: 'Room' }} />
          <Stack.Screen name="world" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="edit-profile" options={{ title: 'Edit profile' }} />
          <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
          <Stack.Screen name="user/[username]" options={{ title: 'Profile' }} />
          <Stack.Screen name="friends" options={{ title: 'Friends' }} />
          <Stack.Screen name="find-friends" options={{ title: 'Find people' }} />
          <Stack.Screen name="avatar" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={status === 'recovery'}>
          <Stack.Screen name="reset-password" options={{ headerShown: false }} />
        </Stack.Protected>

        {/* Email links land here in any state; the screen finishes the sign-in and routes onward. */}
        <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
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
