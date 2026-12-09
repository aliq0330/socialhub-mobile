import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Notice, Text } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';
import { useT } from '@/core/i18n';

/** First screen for signed-out users. Also explains clearly when no backend is configured. */
export function WelcomeScreen() {
  const t = useT();
  useAuthState();
  const configured = authController.isBackendConfigured;

  return (
    <AuthLayout title={t('auth.welcomeScreen.welcomeSocialHub')} subtitle={t('auth.welcomeScreen.hangOutVirtualPlacesPlay')} icon="sparkles">
      {!configured ? (
        <Notice
          tone="warning"
          title={t('auth.welcomeScreen.backendConnected')}
          message={t('auth.welcomeScreen.buildSupabaseProjectConfiguredSo')}
        />
      ) : null}

      <Button label={t('common.shared.createAccount')} icon="person-add-outline" fullWidth onPress={() => router.push('/sign-up')} disabled={!configured} />
      <Button label={t('common.shared.sign')} variant="secondary" fullWidth onPress={() => router.push('/login')} disabled={!configured} />

      {configured ? (
        <View style={{ gap: 8 }}>
          <Button label={t('auth.welcomeScreen.continueGoogle')} icon="logo-google" variant="secondary" fullWidth disabled />
          <Button label={t('auth.welcomeScreen.continueApple')} icon="logo-apple" variant="secondary" fullWidth disabled />
          <Text variant="caption" tone="muted">
            {t('auth.welcomeScreen.googleAppleSignPreparedBut')}</Text>
        </View>
      ) : (
        <Button
          label={t('auth.welcomeScreen.continueDemoMode')}
          icon="flask-outline"
          variant="secondary"
          fullWidth
          onPress={() => authController.enterDemo()}
        />
      )}
    </AuthLayout>
  );
}
