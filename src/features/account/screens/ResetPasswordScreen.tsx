import { useRef, useState } from 'react';

import { Button, Icon, Notice, TextField, type TextFieldHandle } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { authController } from '../services';
import { validatePassword } from '../validation';
import { useT } from '@/core/i18n';

/** Reached only while the auth state is `recovery` (after opening a password-reset link). */
export function ResetPasswordScreen() {
  const t = useT();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<TextFieldHandle>(null);

  const passwordError = submitted ? validatePassword(password) : null;
  const confirmError = submitted && confirm !== password ? t('auth.resetPasswordScreen.passwordsDoMatch') : null;

  const matches = confirm === password && !validatePassword(password);

  const submit = async () => {
    setSubmitted(true);
    setError(null);
    if (validatePassword(password) || confirm !== password) return;
    setBusy(true);
    const result = await authController.completePasswordRecovery(password);
    setBusy(false);
    if (!result.ok) setError(result.error.message);
    // On success the status becomes `signedIn` and the guard moves to Home.
  };

  return (
    <AuthLayout title={t('auth.resetPasswordScreen.chooseNewPassword')} subtitle={t('auth.resetPasswordScreen.signedResetLinkSetNew')} onBack={() => void authController.cancelRecovery()}>
      {error ? <Notice tone="error" message={error} /> : null}
      <TextField
        label={t('auth.resetPasswordScreen.newPassword')}
        icon="lock"
        value={password}
        onChangeText={setPassword}
        secure
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={passwordError}
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        label={t('auth.resetPasswordScreen.confirmNewPassword')}
        icon="lock"
        success={confirm.length > 0 && confirm === password && !validatePassword(password) ? '' : null}
        inputRef={confirmRef}
        trailing={matches ? <Icon name="check" size={18} tone="success" /> : undefined}
        value={confirm}
        onChangeText={setConfirm}
        secure
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={confirmError}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button label={t('auth.resetPasswordScreen.saveNewPassword')} fullWidth loading={busy} onPress={() => void submit()} />
    </AuthLayout>
  );
}
