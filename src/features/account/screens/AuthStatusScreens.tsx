import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStyles, type Theme } from '@/core/theme';
import { Button, ErrorState, Screen, Spinner, Text } from '@/shared/components';

import { useAuthState } from '../hooks/useAuth';
import { authController } from '../services';
import { useT } from '@/core/i18n';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background, paddingHorizontal: 16 },
  brand: { paddingBottom: 10, fontWeight: '800' as const },
  card: { marginTop: 'auto' as const, marginBottom: 'auto' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, padding: 16, borderRadius: 24, backgroundColor: t.colors.surface },
});

/** Shown while the stored session is being checked: no wrong screen flashes before it finishes. */
export function AuthLoadingScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top }]} accessibilityRole="progressbar" accessibilityLabel={t('auth.authLoadingScreen.checkingSession')}>
      <Text variant="heading" style={styles.brand}>{t('auth.welcomeScreen.brand')}</Text>
      <View style={styles.card}>
        <Spinner />
        <Text variant="caption" tone="secondary" style={{ fontSize: 13 }}>
          {t('auth.authLoadingScreen.checkingSession2')}</Text>
      </View>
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
