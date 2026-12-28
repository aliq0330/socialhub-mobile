import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useTheme } from '@/core/theme';
import { Button, Icon, Notice, ProgressBar, Text, TextField, Toggle, type TextFieldHandle } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { useUsernameAvailability } from '../hooks/useUsernameAvailability';
import { authController } from '../services';
import { normalizeUsername, passwordStrength, validateDisplayName, validateEmail, validatePassword, validateUsername } from '../validation';
import { useT } from '@/core/i18n';

export function SignUpScreen() {
  const t = useT();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const usernameRef = useRef<TextFieldHandle>(null);
  const { colors } = useTheme();
  const emailRef = useRef<TextFieldHandle>(null);
  const passwordRef = useRef<TextFieldHandle>(null);
  const availability = useUsernameAvailability(username);

  const usernameError = submitted ? validateUsername(username) : null;
  const emailError = submitted ? validateEmail(email) : null;
  const passwordError = submitted ? validatePassword(password) : null;
  const displayNameError = submitted && displayName.trim() ? validateDisplayName(displayName) : null;

  // Only problems are written under the field; a free name shows the green check inside it.
  const usernameProblem =
    usernameError ?? (availability.state === 'taken' ? t('common.shared.usernameAlreadyTaken') : availability.state === 'invalid' ? availability.message : null);

  const submit = async () => {
    setSubmitted(true);
    setFormError(null);
    if (validateUsername(username) || validateEmail(email) || validatePassword(password) || (displayName.trim() && validateDisplayName(displayName))) return;
    if (availability.state === 'taken') return;
    if (!accepted) {
      setFormError(t('auth.signUpScreen.acceptTermsFirst'));
      return;
    }
    setBusy(true);
    const result = await authController.signUp({
      email: email.trim(),
      password,
      username: normalizeUsername(username),
      displayName: displayName.trim() || undefined,
      acceptedTermsAt: new Date().toISOString(),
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
    <AuthLayout title={t('auth.signUpScreen.createAccount')} subtitle={t('auth.signUpScreen.pickUsernameThenConfirmEmail')} gap={12}>
      {formError ? <Notice tone="error" message={formError} /> : null}
      <TextField
        label={t('auth.signUpScreen.displayNameOptional')}
        icon="person-outline"
        value={displayName}
        onChangeText={setDisplayName}
        autoComplete="name"
        textContentType="name"
        maxLength={60}
        error={displayNameError}
        returnKeyType="next"
        onSubmitEditing={() => usernameRef.current?.focus()}
      />
      <TextField
        label={t('common.shared.username')}
        icon="people-outline"
        inputRef={usernameRef}
        value={username ? `@${username}` : ''}
        onChangeText={(next) => setUsername(next.replace(/^@+/, ''))}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        maxLength={21}
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        error={usernameProblem}
        trailing={
          availability.state === 'available' ? (
            <View accessible accessibilityLabel={t('auth.signUpScreen.available', { value: normalizeUsername(username) })}>
              <Icon name="checkmark" size={18} color={colors.success} />
            </View>
          ) : null
        }
      />
      <TextField
        label={t('common.shared.email')}
        icon="mail"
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
        label={t('common.shared.password')}
        icon="lock"
        inputRef={passwordRef}
        value={password}
        onChangeText={setPassword}
        secure
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={passwordError}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <View accessibilityLabel={t('auth.signUpScreen.passwordStrength')}>
        <ProgressBar value={passwordStrength(password)} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Toggle value={accepted} onValueChange={setAccepted} accessibilityLabel={t('auth.signUpScreen.acceptTerms')} />
        <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('auth.signUpScreen.acceptTerms')}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button compact variant="secondary" label={t('legal.terms.title')} onPress={() => router.push(ROUTES.terms)} />
        <Button compact variant="secondary" label={t('legal.privacy.title')} onPress={() => router.push(ROUTES.privacyText)} />
      </View>
      <Button label={t('auth.signUpScreen.submit')} fullWidth loading={busy} onPress={() => void submit()} />
    </AuthLayout>
  );
}
