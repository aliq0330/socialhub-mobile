import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { Button, Notice, Text, TextField, type TextFieldHandle } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useUsernameAvailability } from '../hooks/useUsernameAvailability';
import { authController } from '../services';
import { normalizeUsername, validateDisplayName, validateEmail, validatePassword, validateUsername } from '../validation';

export function SignUpScreen() {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const emailRef = useRef<TextFieldHandle>(null);
  const passwordRef = useRef<TextFieldHandle>(null);
  const availability = useUsernameAvailability(username);

  const usernameError = submitted ? validateUsername(username) : null;
  const emailError = submitted ? validateEmail(email) : null;
  const passwordError = submitted ? validatePassword(password) : null;
  const displayNameError = submitted && displayName.trim() ? validateDisplayName(displayName) : null;

  const usernameFeedback =
    availability.state === 'taken'
      ? { error: 'That username is already taken.' }
      : availability.state === 'invalid'
        ? { error: availability.message }
        : availability.state === 'available'
          ? { success: `@${normalizeUsername(username)} is available` }
          : availability.state === 'checking'
            ? { helper: 'Checking availability…' }
            : availability.state === 'error'
              ? { helper: 'Could not check availability. We will check again when you continue.' }
              : { helper: '3-20 characters: letters, numbers and underscores.' };

  const submit = async () => {
    setSubmitted(true);
    setFormError(null);
    if (validateUsername(username) || validateEmail(email) || validatePassword(password) || (displayName.trim() && validateDisplayName(displayName))) return;
    if (availability.state === 'taken') return;
    setBusy(true);
    const result = await authController.signUp({
      email: email.trim(),
      password,
      username: normalizeUsername(username),
      displayName: displayName.trim() || undefined,
    });
    setBusy(false);
    if (!result.ok) {
      setFormError(result.error.message);
      return;
    }
    if (result.value.needsEmailVerification) {
      router.replace({ pathname: '/verify-email', params: { email: email.trim() } });
    }
    // Otherwise a session already exists and the navigation guard moves to Home.
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Pick a username, then confirm your email."
      icon="person-add"
      footer={
        <Text variant="caption" tone="secondary">
          Already have an account?{' '}
          <Text variant="captionStrong" tone="accent" onPress={() => router.replace('/login')} accessibilityRole="link">
            Sign in
          </Text>
        </Text>
      }
    >
      {formError ? <Notice tone="error" message={formError} /> : null}
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        maxLength={21}
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        {...(usernameError ? { error: usernameError } : usernameFeedback)}
      />
      <TextField
        label="Display name (optional)"
        value={displayName}
        onChangeText={setDisplayName}
        autoComplete="name"
        textContentType="name"
        maxLength={60}
        error={displayNameError}
        returnKeyType="next"
      />
      <TextField
        label="Email"
        inputRef={emailRef}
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
        autoComplete="password-new"
        textContentType="newPassword"
        error={passwordError}
        helper="At least 8 characters with a letter and a number."
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button label="Create account" fullWidth loading={busy} onPress={() => void submit()} />
    </AuthLayout>
  );
}
