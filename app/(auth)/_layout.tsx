import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation';

export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  const screenOptions = useStackScreenOptions();
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-up" options={{ title: '' }} />
      <Stack.Screen name="login" options={{ title: '' }} />
      <Stack.Screen name="forgot-password" options={{ title: '' }} />
      <Stack.Screen name="verify-email" options={{ title: '', headerBackVisible: false }} />
    </Stack>
  );
}
