import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { View } from 'react-native';

import { Button, Notice, Text, TextField, type TextFieldHandle } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { authController, accountServices } from '../services';
import { validateEmail } from '../validation';
import { useT } from '@/core/i18n';

export function LoginScreen() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const passwordRef = useRef<TextFieldHandle>(null);

  const emailError = submitted ? validateEmail(email) : null;
  const passwordError = submitted && password.length === 0 ? t('auth.loginScreen.enterPassword') : null;

  const submit = async () => {
    setSubmitted(true);
    setError(null);
    if (validateEmail(email) || password.length === 0) return;
    setBusy(true);
    const result = await authController.signIn({ email: email.trim(), password });
    setBusy(false);
    if (!result.ok) setError(result.error);
    // On success the navigation guard moves to Home.
  };

  const resend = async () => {
    setBusy(true);
    await accountServices.auth.resendVerification(email.trim());
    setBusy(false);
    router.push({ pathname: '/verify-email', params: { email: email.trim() } });
  };

  return (
    <AuthLayout title={t('auth.loginScreen.welcomeBack')} subtitle={t('common.shared.signContinue')}>
      {error ? <Notice tone="error" message={error.message} /> : null}
      {error?.code === 'email_not_confirmed' ? (
        <Button label={t('auth.loginScreen.resendVerificationEmail')} variant="secondary" fullWidth loading={busy} onPress={() => void resend()} />
      ) : null}
      <TextField
        label={t('common.shared.email')}
        icon="mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        error={emailError}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        label={t('common.shared.password')}
        icon="lock"
        inputRef={passwordRef}
        value={password}
        onChangeText={setPassword}
        secure
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        error={passwordError}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <View style={{ alignItems: 'flex-end' }}>
        <Button label={t('auth.loginScreen.forgotPassword')} variant="ghost" compact onPress={() => router.push('/forgot-password')} />
      </View>
      <Button label={t('common.shared.sign')} fullWidth loading={busy} onPress={() => void submit()} />
      <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('auth.loginScreen.or')}</Text>
      <Button label={t('auth.welcomeScreen.browseDemo')} variant="outline" fullWidth onPress={() => authController.enterGuest()} />
      <Button label={t('auth.loginScreen.newHere')} variant="ghost" compact fullWidth onPress={() => router.replace('/sign-up')} />
    </AuthLayout>
  );
}
