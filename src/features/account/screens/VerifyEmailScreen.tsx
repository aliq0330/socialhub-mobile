import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Notice, Text } from '@/shared/components';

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
    <AuthLayout title={t('common.shared.checkEmail')} subtitle={address ? t('auth.verifyEmailScreen.weSentVerificationLink', { address }) : t('auth.verifyEmailScreen.weSentVerificationLink2')} icon="mail">
      <Notice
        tone="info"
        message={t('auth.verifyEmailScreen.openLinkDeviceSocialHubOpens')}
      />
      {message ? <Notice tone={message.tone} message={message.text} /> : null}
      <Button
        label={cooldown.active ? t('auth.verifyEmailScreen.resendS', { remaining: cooldown.remaining }) : t('auth.verifyEmailScreen.resendVerificationEmail')}
        variant="secondary"
        fullWidth
        loading={busy}
        disabled={!address || cooldown.active}
        onPress={() => void resend()}
      />
      <Button label={t('auth.verifyEmailScreen.iAlreadyVerifiedSign')} fullWidth onPress={() => router.replace('/login')} />
      <Text variant="caption" tone="muted">
        {t('auth.verifyEmailScreen.wrongAddressGoBackCreate')}</Text>
    </AuthLayout>
  );
}
