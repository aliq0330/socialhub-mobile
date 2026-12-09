import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Notice, Text } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useCooldown } from '../hooks/useCooldown';
import { accountServices } from '../services';

/** Shown after sign-up. Verification itself completes when the emailed link opens the app. */
export function VerifyEmailScreen() {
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
      setMessage({ tone: 'success', text: 'We sent a new verification email.' });
      cooldown.start();
    } else {
      setMessage({ tone: 'error', text: result.error.message });
    }
  };

  return (
    <AuthLayout title="Check your email" subtitle={address ? `We sent a verification link to ${address}.` : 'We sent you a verification link.'} icon="mail">
      <Notice
        tone="info"
        message="Open the link on this device. SocialHub opens and signs you in. It can take a minute to arrive; check your spam folder too."
      />
      {message ? <Notice tone={message.tone} message={message.text} /> : null}
      <Button
        label={cooldown.active ? `Resend in ${cooldown.remaining}s` : 'Resend verification email'}
        variant="secondary"
        fullWidth
        loading={busy}
        disabled={!address || cooldown.active}
        onPress={() => void resend()}
      />
      <Button label="I already verified, sign in" fullWidth onPress={() => router.replace('/login')} />
      <Text variant="caption" tone="muted">
        Wrong address? Go back and create the account again with the correct email.
      </Text>
    </AuthLayout>
  );
}
