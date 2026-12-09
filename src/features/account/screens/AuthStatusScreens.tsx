import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, ErrorState, Screen, Text } from '@/shared/components';

import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  center: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: t.spacing.md, backgroundColor: t.colors.background, padding: t.spacing.xl },
});

/** Shown while the stored session is being checked: no wrong screen flashes before it finishes. */
export function AuthLoadingScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={t('auth.authLoadingScreen.checkingSession')}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text variant="caption" tone="secondary">
        {t('auth.authLoadingScreen.checkingSession2')}</Text>
    </View>
  );
}

/** The session check failed (for example, no connection). The stored session is kept. */
export function AuthErrorScreen() {
  const t = useT();
  const { error } = useAuthState();
  return (
    <Screen scroll={false} safeTop>
      <ErrorState
        title={t('auth.authErrorScreen.couldCheckSession')}
        message={error?.message ?? t('auth.authErrorScreen.somethingWentWrongCheckConnection')}
        onRetry={() => void authController.retry()}
      />
    </Screen>
  );
}

/** Target of the links in verification and password-reset emails. */
export function AuthCallbackScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const { status } = useAuthState();
  const [failure, setFailure] = useState<string | null>(null);
  const code = typeof params.code === 'string' ? params.code : null;
  const linkError = typeof params.error_description === 'string' ? params.error_description : typeof params.error === 'string' ? params.error : null;

  useEffect(() => {
    if (!code) return;
    // The controller exchanges each code once, even if this effect runs twice.
    void authController.handleEmailLink(code).then((result) => {
      if (!result.ok) setFailure(result.error.message);
    });
  }, [code]);

  // After the link is redeemed the state changes; move on to where that state belongs.
  useEffect(() => {
    if (status === 'signedIn') router.replace('/');
    else if (status === 'recovery') router.replace('/reset-password');
  }, [status]);

  const problem = failure ?? (!code ? (linkError ?? t('auth.authCallbackScreen.linkNothingDoOpenLink')) : null);

  if (problem) {
    return (
      <Screen scroll={false} safeTop>
        <ErrorState title={t('auth.authCallbackScreen.couldCompleteLink')} message={t('auth.authCallbackScreen.alreadyConfirmedEmailSignNow', { problem })} />
        <Button
          label={status === 'signedIn' ? t('auth.authCallbackScreen.goHome') : t('auth.authCallbackScreen.backSign')}
          fullWidth
          onPress={() => router.replace(status === 'signedIn' ? '/' : '/login')}
        />
      </Screen>
    );
  }
  return <AuthLoadingScreen />;
}
