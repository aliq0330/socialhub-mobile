import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { Button, Notice, Text, TextField, type TextFieldHandle } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { authController, accountServices } from '../services';
import { validateEmail } from '../validation';

export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const passwordRef = useRef<TextFieldHandle>(null);

  const emailError = submitted ? validateEmail(email) : null;
  const passwordError = submitted && password.length === 0 ? 'Enter your password.' : null;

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
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue."
      icon="log-in"
      footer={
        <Text variant="caption" tone="secondary">
          New here?{' '}
          <Text variant="captionStrong" tone="accent" onPress={() => router.replace('/sign-up')} accessibilityRole="link">
            Create an account
          </Text>
        </Text>
      }
    >
      {error ? <Notice tone="error" message={error.message} /> : null}
      {error?.code === 'email_not_confirmed' ? (
        <Button label="Resend verification email" variant="secondary" fullWidth loading={busy} onPress={() => void resend()} />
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
        error={emailError}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        label="Password"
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
      <Text variant="captionStrong" tone="accent" onPress={() => router.push('/forgot-password')} accessibilityRole="link" style={{ alignSelf: 'flex-end' }}>
        Forgot password?
      </Text>
      <Button label="Sign in" fullWidth loading={busy} onPress={() => void submit()} />
    </AuthLayout>
  );
}
