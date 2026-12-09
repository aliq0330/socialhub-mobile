import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Notice, TextField } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useCooldown } from '../hooks/useCooldown';
import { accountServices } from '../services';
import { validateEmail } from '../validation';
import { useT } from '@/core/i18n';

export function ForgotPasswordScreen() {
  const t = useT();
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
    <AuthLayout title={t('auth.forgotPasswordScreen.resetPassword')} subtitle={t('auth.forgotPasswordScreen.enterEmailWeSendLink')} icon="key">
      {error ? <Notice tone="error" message={error} /> : null}
      {sent ? (
        <Notice
          tone="success"
          title={t('common.shared.checkEmail')}
          message={t('auth.forgotPasswordScreen.accountExistsAddressResetLink')}
        />
      ) : null}
      <TextField
        label={t('common.shared.email')}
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
        label={cooldown.active ? t('auth.forgotPasswordScreen.sendAgainS', { remaining: cooldown.remaining }) : sent ? t('auth.forgotPasswordScreen.sendLinkAgain') : t('auth.forgotPasswordScreen.sendResetLink')}
        fullWidth
        loading={busy}
        disabled={cooldown.active}
        onPress={() => void submit()}
      />
      <Button label={t('auth.forgotPasswordScreen.backSign')} variant="ghost" fullWidth onPress={() => router.replace('/login')} />
    </AuthLayout>
  );
}
