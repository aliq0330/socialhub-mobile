import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Notice, TextField } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useCooldown } from '../hooks/useCooldown';
import { accountServices } from '../services';
import { validateEmail } from '../validation';

export function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cooldown = useCooldown(60);

  const submit = async () => {
    setSubmitted(true);
    setError(null);
    if (validateEmail(email)) return;
    setBusy(true);
    const result = await accountServices.auth.requestPasswordReset(email.trim());
    setBusy(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setSent(true);
    cooldown.start();
  };

  return (
    <AuthLayout title="Reset your password" subtitle="Enter your email and we will send you a link to choose a new password." icon="key">
      {error ? <Notice tone="error" message={error} /> : null}
      {sent ? (
        <Notice
          tone="success"
          title="Check your email"
          message="If an account exists for that address, a reset link is on its way. Open the link on this device to choose a new password."
        />
      ) : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        error={submitted ? validateEmail(email) : null}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button
        label={cooldown.active ? `Send again in ${cooldown.remaining}s` : sent ? 'Send the link again' : 'Send reset link'}
        fullWidth
        loading={busy}
        disabled={cooldown.active}
        onPress={() => void submit()}
      />
      <Button label="Back to sign in" variant="ghost" fullWidth onPress={() => router.replace('/login')} />
    </AuthLayout>
  );
}
