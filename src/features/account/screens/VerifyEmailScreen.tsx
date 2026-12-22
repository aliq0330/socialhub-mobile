import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, EmptyState, Notice } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useCooldown } from '../hooks/useCooldown';
import { accountServices } from '../services';
import { useT } from '@/core/i18n';

/** Shown after sign-up. Verification itself completes when the emailed link opens the app. */
export function VerifyEmailScreen() {
  const t = useT();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const address = typeof email === 'string' ? email : '';
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const cooldown = useCooldown(60);

  const resend = async () => {
    if (!address) return;
    setBusy(true);
    setMessage(null);
    const result = await accountServices.auth.resendVerification(address);
    setBusy(false);
    if (result.ok) {
      setMessage({ tone: 'success', text: t('auth.verifyEmailScreen.weSentNewVerificationEmail') });
      cooldown.start();
    } else {
      setMessage({ tone: 'error', text: result.error.message });
    }
  };

  return (
    <AuthLayout backTo="/sign-up" gap={12}>
      <View style={{ paddingTop: 52 }}>
        <EmptyState
          icon="mail"
          title={t('auth.verifyEmailScreen.checkTitle')}
          description={address ? t('auth.verifyEmailScreen.weSentVerificationLink', { address }) : t('auth.verifyEmailScreen.weSentVerificationLink2')}
        />
      </View>
      {message ? <Notice tone={message.tone} message={message.text} /> : null}
      <Button label={t('auth.verifyEmailScreen.iAlreadyVerifiedSign')} fullWidth onPress={() => router.replace('/login')} />
      <Button
        label={cooldown.active ? t('auth.verifyEmailScreen.resendS', { remaining: cooldown.remaining }) : t('auth.verifyEmailScreen.resendVerificationEmail')}
        variant="secondary"
        fullWidth
        loading={busy}
        disabled={!address || cooldown.active}
        onPress={() => void resend()}
      />
      <Button label={t('auth.verifyEmailScreen.useAnotherEmail')} variant="ghost" compact fullWidth onPress={() => router.replace('/sign-up')} />
    </AuthLayout>
  );
}
