import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Notice, Text } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';

/** First screen for signed-out users. Also explains clearly when no backend is configured. */
export function WelcomeScreen() {
  useAuthState();
  const configured = authController.isBackendConfigured;

  return (
    <AuthLayout title="Welcome to SocialHub" subtitle="Hang out in virtual places, play, and meet people. Create an account to get started." icon="sparkles">
      {!configured ? (
        <Notice
          tone="warning"
          title="No backend connected"
          message="This build has no Supabase project configured, so accounts cannot be created or signed in. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (see docs/SUPABASE-SETUP.md), or look around in demo mode with sample data."
        />
      ) : null}

      <Button label="Create account" icon="person-add-outline" fullWidth onPress={() => router.push('/sign-up')} disabled={!configured} />
      <Button label="Sign in" variant="secondary" fullWidth onPress={() => router.push('/login')} disabled={!configured} />

      {configured ? (
        <View style={{ gap: 8 }}>
          <Button label="Continue with Google" icon="logo-google" variant="secondary" fullWidth disabled />
          <Button label="Continue with Apple" icon="logo-apple" variant="secondary" fullWidth disabled />
          <Text variant="caption" tone="muted">
            Google and Apple sign-in are prepared but not set up yet. They need provider settings in the Supabase dashboard.
          </Text>
        </View>
      ) : (
        <Button
          label="Continue in demo mode"
          icon="flask-outline"
          variant="secondary"
          fullWidth
          onPress={() => authController.enterDemo()}
        />
      )}
    </AuthLayout>
  );
}
